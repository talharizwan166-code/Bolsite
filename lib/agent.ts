import { callAgent, type ChatMessage, type ToolCall } from "@/lib/ai";
import { AGENT_SYSTEM_PROMPT, fillPrompt } from "@/lib/agent-prompt";
import { fixImageUrls } from "@/lib/images";
import { applyOperation, OperationError } from "@/lib/operations";
import { TOOLS, parseToolCall, type AgentAction, type Clarification } from "@/lib/tools";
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
 */

export type AgentRequest = {
  command: string;
  site: SiteSchema;
  selectedSectionId?: string;
  history: string[];
};

export type AgentResponse = {
  operations: AgentAction[];
  message: string;
  /** Set when the agent asked a question instead of editing; operations is then empty. */
  clarification?: Clarification;
  meta: { model: string; rounds: number; ms: number; promptTokens?: number; completionTokens?: number };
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
    theme: site.theme,
    sections: site.sections.map((s) => ({ id: s.id, type: s.type, style: s.style, props: compactValue(s.props) })),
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
    const parsed = parseToolCall({ ...call, args: fixImageUrls(call.args, imageSeeds) });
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

export function buildSystemPrompt(req: AgentRequest): string {
  return fillPrompt(AGENT_SYSTEM_PROMPT, {
    siteLanguage: "English",
    siteJson: JSON.stringify(compactSite(req.site)),
    selection: req.selectedSectionId ? JSON.stringify({ sectionId: req.selectedSectionId }) : "none",
    lastEditedSectionId: "none",
    history: req.history.length ? JSON.stringify(req.history) : "none",
  });
}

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
      return {
        operations: check.actions,
        message: summarize(check.actions, req.site),
        meta: meta(),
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
