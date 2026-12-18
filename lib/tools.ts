import { z } from "zod";
import type { ToolDefinition } from "@/lib/ai";
import { LIST_KEYS, OPERATION_ARGS, OperationSchema, type Operation, type OperationName } from "@/lib/operations";
import { SECTION_PROPS, SECTION_TYPES } from "@/lib/schema";
import type { SectionType } from "@/types/site";

/**
 * The agent's tools: every operation in lib/operations.ts as an OpenAI-style function tool, plus `undo`.
 * Parameters are generated from the same Zod schemas that validate the calls, so they cannot drift.
 * (Zod 4's built-in z.toJSONSchema is used: the zod-to-json-schema package does not support Zod 4.)
 */

type JsonSchema = Record<string, unknown>;

/** Strip keys that add tokens but no meaning for the model. */
function clean(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(clean);
  if (typeof node !== "object" || node === null) return node;
  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "$schema" || key === "propertyNames") continue;
    if ((key === "maximum" || key === "minimum") && Math.abs(value as number) >= Number.MAX_SAFE_INTEGER) continue;
    out[key] = clean(value);
  }
  return out;
}

export function toJsonSchema(schema: z.ZodType): JsonSchema {
  return clean(z.toJSONSchema(schema, { io: "input", unrepresentable: "any" })) as JsonSchema;
}

/* ------------------------------------------------------------------ */
/* Compact props signatures, e.g. hero { heading, headingSize: md|lg } */
/* ------------------------------------------------------------------ */

function typeOf(s: JsonSchema): string {
  if (Array.isArray(s.enum)) return (s.enum as string[]).join("|");
  if (s.type === "array") return `[${typeOf(s.items as JsonSchema)}]`;
  if (s.type === "object" && s.properties) {
    const props = s.properties as Record<string, JsonSchema>;
    const required = new Set((s.required as string[]) ?? []);
    const fields = Object.entries(props).map(([k, v]) => {
      const t = v.type === "string" && !v.enum ? "" : `: ${typeOf(v)}`;
      return `${k}${required.has(k) ? "" : "?"}${t}`;
    });
    return `{ ${fields.join(", ")} }`;
  }
  return String(s.type ?? "any");
}

/** One line per section type describing its props. Strings are untyped, everything else is shown. */
export function propsSignature(type: SectionType): string {
  return `${type} ${typeOf(toJsonSchema(SECTION_PROPS[type]))}`;
}

const ALL_PROPS = SECTION_TYPES.map((t) => `- ${propsSignature(t)}`).join("\n");

const LISTS = SECTION_TYPES.filter((t) => LIST_KEYS[t].length)
  .map((t) => `${t}.${LIST_KEYS[t].join("/")}`)
  .join(", ");

/* ------------------------------------------------------------------ */
/* Descriptions                                                        */
/* ------------------------------------------------------------------ */

const DESCRIPTIONS: Record<OperationName, string> = {
  create_site:
    "Replace the WHOLE site with a brand-new one. Only for a new website request (\"make a website for a bakery\"), never for small changes. Give 5-7 sections with realistic copy. Props per section type (? = optional):\n" +
    ALL_PROPS,
  add_section:
    "Add one new section. position: \"start\", \"end\" (default) or { after: sectionId }. Props per section type (? = optional):\n" +
    ALL_PROPS,
  remove_section: "Delete a section by its id.",
  move_section: "Move a section one place up or down.",
  update_section_props:
    "Change some props of an existing section (shallow merge: only send the keys that change). Use null to remove an optional prop. Props must match the section's type:\n" +
    ALL_PROPS,
  update_section_style:
    "Change a section's layout style: align (left|center|right), padding (sm|md|lg), background (hex, or null to reset to the theme).",
  update_list_item:
    `Change one item of a list prop by 0-based index. If value is an object it is merged into the item, so { price: "Rs 500" } only changes the price. Lists: ${LISTS}.`,
  add_list_item: `Append one item to a list prop. value must be a complete item. Lists: ${LISTS}.`,
  remove_list_item: `Remove one item from a list prop by 0-based index. Lists: ${LISTS}.`,
  set_theme:
    "Change site-wide theme values: primary, secondary, background, text (hex colours), font, radius. Only send what changes. Keep text readable against background.",
};

const UNDO_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "undo",
    description: "Undo the previous change, exactly like pressing Ctrl+Z. Use for \"undo\", \"wapas karo\", \"pehle jaisa karo\".",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
};

export const TOOLS: ToolDefinition[] = [
  ...(Object.keys(OPERATION_ARGS) as OperationName[]).map(
    (name): ToolDefinition => ({
      type: "function",
      function: { name, description: DESCRIPTIONS[name], parameters: toJsonSchema(OPERATION_ARGS[name]) },
    }),
  ),
  UNDO_TOOL,
];

export const TOOL_NAMES = TOOLS.map((t) => t.function.name);

/* ------------------------------------------------------------------ */
/* Validating tool calls                                               */
/* ------------------------------------------------------------------ */

/** What the agent asked for: an edit operation, or an undo (handled by the client's history). */
export type AgentAction = Operation | { op: "undo" };

export type ParsedToolCall = { ok: true; action: AgentAction } | { ok: false; id: string; name: string; error: string };

/** Validate one raw tool call with Zod. Never throws. */
export function parseToolCall(call: { id: string; name: string; args: unknown }): ParsedToolCall {
  if (call.name === "undo") return { ok: true, action: { op: "undo" } };
  if (!(call.name in OPERATION_ARGS)) {
    return { ok: false, id: call.id, name: call.name, error: `Unknown tool "${call.name}". Valid: ${TOOL_NAMES.join(", ")}` };
  }
  if (call.args === undefined) return { ok: false, id: call.id, name: call.name, error: "Arguments are not valid JSON" };
  const parsed = OperationSchema.safeParse({ op: call.name, args: call.args });
  if (!parsed.success) {
    const error = parsed.error.issues
      .map((i) => (i.path.length > 1 ? `${i.path.slice(1).join(".")}: ${i.message}` : i.message))
      .join("; ");
    return { ok: false, id: call.id, name: call.name, error };
  }
  return { ok: true, action: parsed.data };
}
