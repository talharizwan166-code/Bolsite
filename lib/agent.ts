import { callAgent, RateLimitError, type ChatMessage, type ToolCall, type ToolDefinition } from "@/lib/ai";
import { AGENT_SYSTEM_PROMPT, fillPrompt } from "@/lib/agent-prompt";
import { fixImageUrls } from "@/lib/images";
import { fixWhatsAppPhones } from "@/lib/whatsapp-args";
import { describeFocus, type HistoryEntry } from "@/lib/context";
import { describeSelection, type Selection } from "@/lib/selection";
import { applyOperation, OperationError } from "@/lib/operations";
import { detectSizeIntent, enforceSizeSteps } from "@/lib/size-rules";
import { BUSINESS_NOTES, SECTION_PROPS_DOC, TOOLS, parseToolCall, type AgentAction, type Clarification } from "@/lib/tools";
import type { SiteSchema } from "@/types/site";

/**
 * Server-side agent: command + site → validated actions.
 *
 * 1. Ask the model for tool calls (tool_choice "required").
 * 2. Replace untrusted image URLs with Picsum seed URLs (lib/images.ts), validate every call with Zod, then dry-run the edits on a copy of the site so wrong ids,
 *    bad props or out-of-range indices are caught on the server.
 * 3. If anything failed, send the errors back to the model ONCE so it can fix its calls.
 * 4. Still failing → reject the whole command. Invalid calls are never returned to the client.
 * If the model calls ask_clarification, its question is returned instead of edits (any edits are dropped).
 * 5. Multi-part commands ("add a menu AND make it darker") that came back with a single edit get ONE follow-up
 *    turn: the model sees its edit as applied and may add the missing parts, or call `finish`. (Some models emit
 *    one tool call per turn.) Invalid follow-up calls are dropped; the first edits still stand.
 */

export type AgentRequest = {
  command: string;
  site: SiteSchema;
  /** What the user clicked in the preview: "this" / "isko" refers to it. */
  selection?: Selection | null;
  /** The section the last edit touched: "it"/"isko" refers to it when nothing is selected. */
  lastEditedSectionId?: string | null;
  /** Recent commands, oldest first, each with what it did (plain strings are accepted too). */
  history: (HistoryEntry | string)[];
};

export type AgentResponse = {
  operations: AgentAction[];
  message: string;
  /** Set when the agent asked a question instead of editing; operations is then empty. */
  clarification?: Clarification;
  meta: {
    model: string;
    rounds: number;
    ms: number;
    promptTokens?: number;
    completionTokens?: number;
    /** Size values the server corrected to one step (see lib/size-rules.ts). */
    adjustments?: string[];
  };
};

export class AgentRejectedError extends Error {
  constructor(message: string, public readonly details: string[]) {
    super(message);
    this.name = "AgentRejectedError";
  }
}

/* ------------------------------------------------------------------ */
/* Compact site JSON (keeps tokens low)                                */
/* ------------------------------------------------------------------ */

const MAX_STRING = 80;
const MAX_LIST = 12;

function compactValue(value: unknown, key = ""): unknown {
  if (typeof value === "string") {
    if (/url$/i.test(key)) return "<image>";
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  }
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_LIST).map((v) => compactValue(v));
    return value.length > MAX_LIST ? [...items, `…+${value.length - MAX_LIST} more`] : items;
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, compactValue(v, k)]));
  }
  return value;
}

/** Ids, types, style and (truncated) props of every section: what the model needs to target edits. */
export function compactSite(site: SiteSchema) {
  return {
    name: site.name,
    ...(site.language ? { language: site.language } : {}),
    theme: site.theme,
    sections: site.sections.map((s) => ({ id: s.id, type: s.type, ...(s.hidden ? { hidden: true } : {}), style: s.style, props: compactValue(s.props) })),
  };
}

/* ------------------------------------------------------------------ */
/* Human summary (generated from the actions, never from model text)  */
/* ------------------------------------------------------------------ */

const human = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();

function describeAction(action: AgentAction, site: SiteSchema): string {
  const typeOf = (id: string) => site.sections.find((s) => s.id === id)?.type ?? "section";
  switch (action.op) {
    case "undo":
      return "Undid the last change";
    case "ask_clarification":
      return `Asked: ${action.args.question}`;
    case "create_site":
      return `Created "${action.args.name}" with ${action.args.sections.length} sections`;
    case "add_section":
      return `Added a ${action.args.type} section`;
    case "remove_section":
      return `Removed the ${typeOf(action.args.sectionId)} section`;
    case "move_section":
      return `Moved the ${typeOf(action.args.sectionId)} section ${action.args.direction}`;
    case "update_section_props":
      return `Updated ${typeOf(action.args.sectionId)} ${Object.keys(action.args.props).map(human).join(", ")}`;
    case "update_section_style":
      return `Restyled the ${typeOf(action.args.sectionId)} section`;
    case "update_list_item":
      return `Edited ${typeOf(action.args.sectionId)} ${action.args.listKey} #${action.args.index + 1}`;
    case "add_list_item":
      return `Added an item to ${typeOf(action.args.sectionId)} ${action.args.listKey}`;
    case "remove_list_item":
      return `Removed ${typeOf(action.args.sectionId)} ${action.args.listKey} #${action.args.index + 1}`;
    case "set_theme":
      return `Changed theme ${Object.keys(action.args).join(", ")}`;
    case "rename_site":
      return `Renamed the site to "${action.args.name}"`;
    case "set_section_hidden":
      return `${action.args.hidden ? "Hid" : "Showed"} the ${typeOf(action.args.sectionId)} section`;
    case "duplicate_section":
      return `Duplicated the ${typeOf(action.args.sectionId)} section`;
    case "set_site_language":
      return `Switched the site language to ${action.args.language === "ur" ? "Urdu" : "English"}`;
    case "move_section_to":
      return `Moved the ${typeOf(action.args.sectionId)} section to position ${action.args.index + 1}`;
    case "set_menu_ordering":
      return action.args.orderable ? "Turned on online ordering for the menu" : "Turned off online ordering for the menu";
  }
}

export function summarize(actions: AgentAction[], site: SiteSchema): string {
  let current = site;
  const parts = actions.map((a) => {
    const text = describeAction(a, current);
    if (a.op !== "undo" && a.op !== "ask_clarification") {
      try {
        current = applyOperation(current, a);
      } catch {
        /* summary only */
      }
    }
    return text;
  });
  return parts.join("; ");
}

/* ------------------------------------------------------------------ */
/* Validation: Zod + dry run                                           */
/* ------------------------------------------------------------------ */

type CheckResult = { actions: AgentAction[]; results: Map<string, string>; errors: string[] };

/**
 * Validate tool calls and dry-run them in order against the site.
 * `results` maps each tool call id to "OK" or an error, for the repair round.
 * After an `undo`, later edits cannot be dry-run (the server has no history); the client re-validates them.
 */
export function checkToolCalls(calls: ToolCall[], site: SiteSchema): CheckResult {
  const actions: AgentAction[] = [];
  const results = new Map<string, string>();
  const errors: string[] = [];
  let current: SiteSchema | null = site;
  let failed = false;
  const imageSeeds = new Map<string, number>();

  for (const call of calls) {
    // Before Zod, so an invented relative path ("cake.jpg") is fixed instead of rejected.
    // Also before Zod: a local WhatsApp number ("0300 1234567") becomes international (+923001234567).
    const parsed = parseToolCall({ ...call, args: fixWhatsAppPhones(call.name, fixImageUrls(call.args, imageSeeds), current ?? site) });
    if (!parsed.ok) {
      results.set(call.id, `ERROR: ${parsed.error}`);
      errors.push(`${call.name}: ${parsed.error}`);
      failed = true;
      continue;
    }
    const { action } = parsed;
    if (action.op === "ask_clarification") {
      // Nothing to dry-run: a question never edits the site.
    } else if (action.op === "undo") {
      current = null;
    } else if (current && !failed) {
      try {
        current = applyOperation(current, action);
      } catch (err) {
        const msg = err instanceof OperationError ? err.message : String(err);
        results.set(call.id, `ERROR: ${msg}`);
        errors.push(msg);
        failed = true;
        continue;
      }
    } else if (failed) {
      results.set(call.id, "NOT APPLIED: an earlier call failed");
      actions.push(action);
      continue;
    }
    results.set(call.id, "OK");
    actions.push(action);
  }
  return { actions, results, errors };
}

/* ------------------------------------------------------------------ */
/* Run                                                                 */
/* ------------------------------------------------------------------ */

/** History as one line per command: `"make the logo bigger" → update_section_props sec_nav01 {"logoSize":"lg"}`. */
export function formatHistory(history: AgentRequest["history"]): string {
  if (!history.length) return "none";
  return (
    "\n" +
    history
      .map((h) => (typeof h === "string" ? `- "${h}"` : `- "${h.command}" → ${h.result}`))
      .join("\n")
  );
}

export function buildSystemPrompt(req: AgentRequest): string {
  const prompt = fillPrompt(AGENT_SYSTEM_PROMPT, {
    siteLanguage: req.site.language === "ur" ? "Urdu (write all website text in Urdu script, اردو)" : "English",
    siteJson: JSON.stringify(compactSite(req.site)),
    selection: describeSelection(req.site, req.selection),
    lastEditedSectionId: describeFocus(req.site, req.lastEditedSectionId),
    history: formatHistory(req.history),
  });
  return `${prompt}\n\n## Section props (? = optional)\n${SECTION_PROPS_DOC}\n\n## Business features\n${BUSINESS_NOTES}`;
}

/** "and", "aur", "phir", "then", "also", commas, "&": the command probably asks for more than one thing. */
const MULTI_PART = /\b(and|aur|or bhi|phir|then|also|plus|saath)\b|[,&]|اور|پھر/i;
export function looksMultiPart(command: string): boolean {
  return MULTI_PART.test(command);
}

const FINISH_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "finish",
    description: "Call this when every part of the user's command has been done and no more edits are needed.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
};

const MAX_FOLLOW_UP_WAIT_S = 30;
/** At most this many extra turns per multi-part command (each costs a request). */
const MAX_FOLLOW_UPS = 2;

const isEdit = (a: AgentAction) => a.op !== "undo" && a.op !== "ask_clarification";

export async function runAgent(req: AgentRequest): Promise<AgentResponse> {
  const started = Date.now();
  const system = buildSystemPrompt(req);
  const messages: ChatMessage[] = [{ role: "user", content: req.command }];
  let promptTokens = 0;
  let completionTokens = 0;

  for (let round = 1; round <= 2; round++) {
    const result = await callAgent({ system, messages, tools: TOOLS });
    promptTokens += result.usage?.promptTokens ?? 0;
    completionTokens += result.usage?.completionTokens ?? 0;

    const check: CheckResult =
      result.toolCalls.length === 0
        ? { actions: [], results: new Map(), errors: ["The AI answered with text instead of edits"] }
        : checkToolCalls(result.toolCalls, req.site);

    const meta = () => ({ model: result.model, rounds: round, ms: Date.now() - started, promptTokens, completionTokens });
    const question = check.actions.find((a) => a.op === "ask_clarification");
    if (question) {
      // A question wins over edits: never apply half a guess. Errors in other calls don't matter then.
      return { operations: [], message: question.args.question, clarification: question.args, meta: meta() };
    }

    if (check.errors.length === 0) {
      let actions = check.actions;
      let rounds = round;
      if (actions.length === 1 && isEdit(actions[0]) && looksMultiPart(req.command)) {
        const more = await continueCommand(system, [...messages, result.assistantMessage], result.toolCalls, req.site, actions);
        promptTokens += more.promptTokens;
        completionTokens += more.completionTokens;
        actions = [...actions, ...more.actions];
        rounds++;
      }
      // "bigger" = exactly one step: correct any size the model jumped or moved the wrong way.
      const sized = enforceSizeSteps(actions, req.site, detectSizeIntent(req.command));
      if (sized.adjustments.length) console.info("[agent] size steps corrected:", sized.adjustments);
      return {
        operations: sized.actions,
        message: summarize(sized.actions, req.site),
        meta: { ...meta(), rounds, ...(sized.adjustments.length ? { adjustments: sized.adjustments } : {}) },
      };
    }

    if (round === 2) throw new AgentRejectedError("The AI's edits were invalid, so nothing was changed. Try rephrasing.", check.errors);

    // Repair round: show the model exactly what failed.
    messages.push(result.assistantMessage);
    if (result.toolCalls.length === 0) {
      messages.push({ role: "user", content: "You must respond by calling one or more tools. Try again." });
    } else {
      for (const call of result.toolCalls) {
        messages.push({ role: "tool", tool_call_id: call.id, content: check.results.get(call.id) ?? "OK" });
      }
      messages.push({
        role: "user",
        content: "Some tool calls failed and NOTHING was applied. Call the corrected full set of tools for my original command.",
      });
    }
  }
  throw new Error("unreachable");
}

/**
 * Follow-up turns for a multi-part command: report the edits so far as applied and let the model add what is
 * missing, until it calls finish, stops editing, or MAX_FOLLOW_UPS is reached. Only edits that validate on top of
 * everything before them are kept; an invalid or failed turn ends the loop (earlier edits still stand).
 */
async function continueCommand(
  system: string,
  messages: ChatMessage[],
  calls: ToolCall[],
  site: SiteSchema,
  done: AgentAction[],
): Promise<{ actions: AgentAction[]; promptTokens: number; completionTokens: number }> {
  const out = { actions: [] as AgentAction[], promptTokens: 0, completionTokens: 0 };
  let current: SiteSchema;
  try {
    current = done.reduce((s, a) => applyOperation(s, a), site);
  } catch {
    return out;
  }
  const history: ChatMessage[] = [...messages];
  let lastCalls = calls;

  for (let turn = 0; turn < MAX_FOLLOW_UPS; turn++) {
    history.push(
      ...lastCalls.map((c): ChatMessage => ({ role: "tool", tool_call_id: c.id, content: "OK, applied." })),
      {
        role: "user",
        content:
          "That part is done. If my command asked for anything else that is not done yet (for example more items), call those tools now (section ids are unchanged). If everything is done, call finish.",
      },
    );
    const call = () => callAgent({ system, messages: history, tools: [...TOOLS, FINISH_TOOL] });
    let result;
    try {
      try {
        result = await call();
      } catch (err) {
        // Free-tier tokens-per-minute limits often trip on these extra calls: wait it out once (max 30 s).
        if (!(err instanceof RateLimitError) || (err.retryAfterSeconds ?? 99) > MAX_FOLLOW_UP_WAIT_S) throw err;
        await new Promise((r) => setTimeout(r, ((err.retryAfterSeconds ?? 0) + 1) * 1000));
        result = await call();
      }
    } catch (err) {
      console.warn("[agent] follow-up turn failed, keeping the edits so far:", err instanceof Error ? err.message : err);
      break;
    }
    if (!result) break;
    out.promptTokens += result.usage?.promptTokens ?? 0;
    out.completionTokens += result.usage?.completionTokens ?? 0;
    const edits = result.toolCalls.filter((c) => c.name !== "finish" && c.name !== "undo" && c.name !== "ask_clarification");
    if (!edits.length) break;
    const check = checkToolCalls(edits, current);
    if (check.errors.length) {
      console.warn("[agent] follow-up edits dropped:", check.errors);
      break;
    }
    const added = check.actions.filter(isEdit);
    try {
      current = added.reduce((s, a) => applyOperation(s, a), current);
    } catch {
      break;
    }
    out.actions.push(...added);
    history.push(result.assistantMessage);
    lastCalls = edits;
    if (result.toolCalls.some((c) => c.name === "finish")) break;
  }
  return out;
}
