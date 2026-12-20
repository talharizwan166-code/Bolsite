import type { AgentAction, Clarification } from "@/lib/tools";
import type { SiteSchema } from "@/types/site";

/**
 * Conversation context sent with every command: which section the user is "on" (focus) and a short
 * history of recent commands with what they did. Pure functions, shared by the store, the agent and tests.
 */

export type HistoryEntry = { command: string; result: string };
export const HISTORY_LENGTH = 6;

const sectionIdOf = (op: AgentAction): string | null =>
  "args" in op && typeof op.args === "object" && op.args !== null && "sectionId" in op.args
    ? String((op.args as { sectionId: unknown }).sectionId)
    : null;

/**
 * The section a batch of edits leaves the user focused on, so "make it bigger" can follow up.
 * Returns undefined when the batch does not change focus (e.g. only set_theme), null when focus is lost
 * (new site, or the focused section was removed).
 */
export function focusAfter(
  ops: readonly AgentAction[],
  before: SiteSchema,
  after: SiteSchema,
  current: string | null,
): string | null | undefined {
  const exists = (id: string) => after.sections.some((s) => s.id === id);
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    switch (op.op) {
      case "create_site":
        return null;
      case "add_section": {
        const old = new Set(before.sections.map((s) => s.id));
        const added = after.sections.filter((s) => !old.has(s.id));
        return added.at(-1)?.id ?? null;
      }
      case "remove_section":
        return current && !exists(current) ? null : undefined;
      case "set_theme":
      case "undo":
      case "ask_clarification":
        continue;
      default: {
        const id = sectionIdOf(op);
        if (id && exists(id)) return id;
      }
    }
  }
  return current && !exists(current) ? null : undefined;
}

/** Describe the focused section for the prompt: `sec_nav01 (navbar)`, or "none". */
export function describeFocus(site: SiteSchema, id: string | null | undefined): string {
  const section = id ? site.sections.find((s) => s.id === id) : undefined;
  return section ? `${section.id} (${section.type})` : "none";
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** A compact one-line description of what one action did, e.g. `update_section_props sec_nav01 {"logoSize":"lg"}`. */
function actionLine(a: AgentAction): string {
  switch (a.op) {
    case "undo":
      return "undo";
    case "ask_clarification":
      return `asked "${a.args.question}"`;
    case "create_site":
      return `create_site "${a.args.name}" (${a.args.sections.map((s) => s.type).join(", ")})`;
    case "add_section":
      return `add_section ${a.args.type}`;
    case "set_theme":
      return `set_theme ${clip(JSON.stringify(a.args), 80)}`;
    case "update_section_props":
      return `update_section_props ${a.args.sectionId} ${clip(JSON.stringify(a.args.props), 80)}`;
    case "update_section_style":
      return `update_section_style ${a.args.sectionId} ${clip(JSON.stringify(a.args.style), 60)}`;
    default:
      return `${a.op} ${sectionIdOf(a) ?? ""}`.trim();
  }
}

/** The history line for a finished command: its operations, the question asked, or why it failed. */
export function historyResult(outcome: { actions?: readonly AgentAction[]; clarification?: Clarification; error?: string }): string {
  if (outcome.clarification) return `asked "${outcome.clarification.question}" options: ${outcome.clarification.options.join(" | ")}`;
  if (outcome.error) return `failed: ${clip(outcome.error, 80)}`;
  const lines = (outcome.actions ?? []).map(actionLine);
  return clip(lines.join("; ") || "no change", 240);
}
