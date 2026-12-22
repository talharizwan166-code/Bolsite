import { z } from "zod";
import type { ToolDefinition } from "@/lib/ai";
import { LIST_KEYS, OPERATION_ARGS, OperationSchema, type Operation, type OperationName } from "@/lib/operations";
import { SECTION_PROPS, SECTION_TYPES } from "@/lib/schema";
import type { SectionType } from "@/types/site";

/**
 * The agent's tools: every operation in lib/operations.ts as an OpenAI-style function tool, plus `undo`
 * and `ask_clarification` (the agent asks a short question instead of guessing; nothing is edited).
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

/** One line per section type; sent once in the system prompt (not in every tool description) to save tokens. */
export const SECTION_PROPS_DOC = SECTION_TYPES.map((t) => `- ${propsSignature(t)}`).join("\n");
/** How to use the WhatsApp, ordering and booking features (Prompt 12.1); sent once after the section props. */
export const BUSINESS_NOTES = [
  `- WhatsApp button ("add a WhatsApp button with 0300 1234567", "whatsapp ka button lagao"): add_section type "whatsapp" { phone: the number in international format, e.g. "+923001234567" (Pakistan: 0300… → +92300…), message: a short greeting the visitor sends, in the site language, label: a short call to action, display: "floating" (default, round button in the corner) or "banner" }.`,
  `- Online orders from the menu ("menu se order lene ka option do", "let customers order"): set_menu_ordering { sectionId: the menu, orderable: true }. For a single item use update_list_item { orderable: true }.`,
  `- Bookings ("add a booking section for haircuts, 30 minutes, 10am to 8pm"): add_section type "booking" { title, services: [{ name, durationMin, price? }], openingHours: { mon, tue, wed, thu, fri, sat, sun: { open: "HH:MM", close: "HH:MM" } or null if closed }, slotMinutes }. 24-hour times ("10:00", "20:00"). No days given = open every day. slotMinutes = the shortest service duration unless the user says otherwise.`,
].join("\n");
const SEE_PROPS = "Props per section type are listed under \"Section props\" in the system prompt.";

const LISTS = SECTION_TYPES.filter((t) => LIST_KEYS[t].length)
  .map((t) => `${t}.${LIST_KEYS[t].join("/")}`)
  .join(", ");

/* ------------------------------------------------------------------ */
/* Descriptions                                                        */
/* ------------------------------------------------------------------ */

const DESCRIPTIONS: Record<OperationName, string> = {
  create_site:
    "Replace the WHOLE site with a brand-new one. Only for a new website request (\"make a website for a bakery\"), never for small changes. Give 5-7 sections with realistic copy. Images: https://picsum.photos/seed/<one-word-keyword>/800/600 only (e.g. seed/cake, seed/bread), never invented URLs. " +
    SEE_PROPS,
  add_section:
    "Add one new section. position: \"start\", \"end\" (default) or { after: sectionId }. Images: https://picsum.photos/seed/<one-word-keyword>/800/600 only (e.g. seed/cake, seed/bread), never invented URLs. " +
    SEE_PROPS,
  remove_section: "Delete a section by its id.",
  move_section: "Move a section one place up or down.",
  update_section_props:
    "Change some props of an existing section (shallow merge: only send the keys that change). Use null to remove an optional prop. Images: https://picsum.photos/seed/<one-word-keyword>/800/600 only (e.g. seed/cake, seed/bread), never invented URLs. Props must match the section's type. Size props move ONE step per \"bigger/smaller\". " +
    SEE_PROPS,
  update_section_style:
    "Change a section's layout style: align (left|center|right), padding (sm|md|lg), background (hex, or null to reset to the theme).",
  update_list_item:
    `Change one item of a list prop by 0-based index. If value is an object it is merged into the item, so { price: "Rs 500" } only changes the price. Images: https://picsum.photos/seed/<one-word-keyword>/800/600 only (e.g. seed/cake, seed/bread), never invented URLs. Lists: ${LISTS}.`,
  add_list_item: `Append ONE item to a list prop. value must be a complete item. To add SEVERAL items, instead call update_section_props once with the complete new list (all existing items + the new ones). Images: https://picsum.photos/seed/<one-word-keyword>/800/600 only (e.g. seed/cake, seed/bread), never invented URLs. Lists: ${LISTS}.`,
  remove_list_item: `Remove one item from a list prop by 0-based index. Lists: ${LISTS}.`,
  rename_site: "Rename the website (the project / business name shown in the editor). Does not change any section text.",
  set_section_hidden: "Hide a section (hidden: true) without deleting it, or show it again (hidden: false). Use for \"hide/chhupa do\" and \"show/dikhao\".",
  duplicate_section: "Insert an exact copy of a section right after it (it gets a new id).",
  set_site_language:
    "Set the language the website's content is written in: \"en\" (English) or \"ur\" (Urdu: right-to-left, Urdu fonts). Only when the user asks to switch the website's language; it does not translate existing text.",
  set_menu_ordering:
    "Turn online ordering on (orderable: true) or off for EVERY item of a menu section at once. Use for \"let customers order\", \"menu se order lene ka option do\", \"online orders band karo\".",
  move_section_to: "Move a section to a 0-based position in the page (0 = top). For one step up or down use move_section.",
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

export const ClarificationSchema = z
  .object({
    question: z.string().trim().min(1).max(200),
    options: z.array(z.string().trim().min(1).max(80)).min(2).max(4),
  })
  .strict();
export type Clarification = z.infer<typeof ClarificationSchema>;

const ASK_CLARIFICATION_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "ask_clarification",
    description:
      "Ask the user one short question instead of editing, with 2-4 answer options. Only when the command is genuinely ambiguous and a wrong guess would be annoying, or to politely refuse an unsafe request and offer a safer option. Never combine with other tools.",
    parameters: toJsonSchema(ClarificationSchema),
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
  ASK_CLARIFICATION_TOOL,
];

export const TOOL_NAMES = TOOLS.map((t) => t.function.name);

/* ------------------------------------------------------------------ */
/* Validating tool calls                                               */
/* ------------------------------------------------------------------ */

/** What the agent asked for: an edit operation, an undo (handled by the client's history), or a question. */
export type AgentAction = Operation | { op: "undo" } | { op: "ask_clarification"; args: Clarification };

export type ParsedToolCall = { ok: true; action: AgentAction } | { ok: false; id: string; name: string; error: string };

/** Validate one raw tool call with Zod. Never throws. */
export function parseToolCall(call: { id: string; name: string; args: unknown }): ParsedToolCall {
  if (call.name === "undo") return { ok: true, action: { op: "undo" } };
  if (call.name === "ask_clarification") {
    const parsed = ClarificationSchema.safeParse(call.args);
    if (!parsed.success) {
      return { ok: false, id: call.id, name: call.name, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
    }
    return { ok: true, action: { op: "ask_clarification", args: parsed.data } };
  }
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
