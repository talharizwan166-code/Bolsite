import { applyOperation } from "@/lib/operations";
import { HEADING_SIZES, LOGO_SIZES, PADDING_KEYS } from "@/lib/schema";
import type { AgentAction } from "@/lib/tools";
import type { SiteSchema } from "@/types/site";

/**
 * Relative size words ("bigger", "bara karo", "much smaller") move a size one step along its scale
 * (two for "much/bohat"), never more. The system prompt tells the model this; enforceSizeSteps() makes
 * sure of it by correcting any size value the model jumped, skipped or moved the wrong way.
 */

/** Ordered scales of every size-like value, smallest first. */
export const PROP_SCALES: Record<string, readonly string[]> = { logoSize: LOGO_SIZES, headingSize: HEADING_SIZES };
export const STYLE_SCALES: Record<string, readonly string[]> = { padding: PADDING_KEYS };

export type SizeIntent = { direction: 1 | -1; steps: 1 | 2 };

const UP = /\b(bigger|larger|large|enlarge|increase|grow|bara|bada|barha|barhao|baray|bare|bari|bigg)\b|بڑا|بڑی|بڑے|بڑھا/i;
const DOWN = /\b(smaller|small|shrink|decrease|reduce|chhota|chota|chhoti|choti|chhote|chote|kam)\b|چھوٹا|چھوٹی|چھوٹے|کم/i;
const MUCH = /\b(much|way|lot|very|bohat|bahut|bohot|boht|bht|zyada|ziada|kaafi|kafi)\b|بہت|زیادہ/i;

/** Detect one clear size direction in a command. Mixed ("logo bigger, heading smaller") → null: trust the model. */
export function detectSizeIntent(command: string): SizeIntent | null {
  const up = UP.test(command);
  const down = DOWN.test(command);
  if (up === down) return null;
  return { direction: up ? 1 : -1, steps: MUCH.test(command) ? 2 : 1 };
}

/** The value `steps` along `scale` from `current`, clamped to the ends. */
export function stepSize(scale: readonly string[], current: string, intent: SizeIntent): string {
  const i = scale.indexOf(current);
  if (i === -1) return current;
  const j = Math.min(scale.length - 1, Math.max(0, i + intent.direction * intent.steps));
  return scale[j];
}

type Fixable = Extract<AgentAction, { op: "update_section_props" | "update_section_style" }>;

/**
 * Rewrite size values in update_section_props / update_section_style so each moves exactly `intent.steps`
 * from the section's current value. Actions are tracked through a dry run so a second edit of the same
 * section sees the first one. Returns the (possibly) corrected actions and a note per correction.
 */
export function enforceSizeSteps(
  actions: readonly AgentAction[],
  site: SiteSchema,
  intent: SizeIntent | null,
): { actions: AgentAction[]; adjustments: string[] } {
  if (!intent) return { actions: [...actions], adjustments: [] };
  const adjustments: string[] = [];
  let current: SiteSchema | null = site;

  const out = actions.map((action): AgentAction => {
    if (!current || (action.op !== "update_section_props" && action.op !== "update_section_style")) {
      if (action.op === "undo") current = null; // can't track past an undo on the server
      else if (current && action.op !== "ask_clarification") current = tryApply(current, action);
      return action;
    }
    const fixed = fixAction(action, current, intent, adjustments);
    current = tryApply(current, fixed);
    return fixed;
  });
  return { actions: out, adjustments };
}

function fixAction(action: Fixable, site: SiteSchema, intent: SizeIntent, notes: string[]): Fixable {
  const section = site.sections.find((s) => s.id === action.args.sectionId);
  if (!section) return action;
  const isProps = action.op === "update_section_props";
  const scales = isProps ? PROP_SCALES : STYLE_SCALES;
  const source = (isProps ? section.props : section.style) as Record<string, unknown>;
  const changes = { ...((isProps ? action.args.props : action.args.style) as Record<string, unknown>) };

  let changed = false;
  for (const [key, value] of Object.entries(changes)) {
    const scale = scales[key];
    const cur = source[key];
    if (!scale || typeof value !== "string" || typeof cur !== "string" || !scale.includes(value)) continue;
    const want = stepSize(scale, cur, intent);
    if (want !== value) {
      notes.push(`${section.type} ${key}: ${value} → ${want} (one ${intent.steps === 2 ? "double " : ""}step from ${cur})`);
      changes[key] = want;
      changed = true;
    }
  }
  if (!changed) return action;
  return isProps
    ? { op: "update_section_props", args: { ...action.args, props: changes } }
    : ({ op: "update_section_style", args: { ...action.args, style: changes } } as Fixable);
}

function tryApply(site: SiteSchema, action: AgentAction): SiteSchema | null {
  try {
    return applyOperation(site, action);
  } catch {
    return null;
  }
}
