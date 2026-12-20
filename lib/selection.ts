import type { Operation } from "@/lib/operations";
import type { Section, SiteSchema } from "@/types/site";

/**
 * Click-to-select: the selected section and, optionally, one text field inside it.
 * Field paths match the renderer's data-field attributes: "heading", "email", or list items like "items.2.name".
 */
export type Selection = { sectionId: string; field?: string };

type FieldRef = { kind: "prop"; key: string } | { kind: "list"; listKey: string; index: number; key: string };

export function parseField(field: string): FieldRef | null {
  const list = field.match(/^(\w+)\.(\d+)\.(\w+)$/);
  if (list) return { kind: "list", listKey: list[1], index: Number(list[2]), key: list[3] };
  return /^\w+$/.test(field) ? { kind: "prop", key: field } : null;
}

/** The current text of a field, or undefined if the path does not exist in the section. */
export function fieldValue(section: Section, field: string): string | undefined {
  const ref = parseField(field);
  if (!ref) return undefined;
  const props = section.props as Record<string, unknown>;
  const value =
    ref.kind === "prop"
      ? props[ref.key]
      : (((props[ref.listKey] as unknown[] | undefined)?.[ref.index] as Record<string, unknown> | undefined)?.[ref.key]);
  return typeof value === "string" ? value : undefined;
}

/** The operation that sets one text field (inline editing): update_section_props, or update_list_item for list items. */
export function fieldEditOperation(sectionId: string, field: string, text: string): Operation | null {
  const ref = parseField(field);
  if (!ref) return null;
  if (ref.kind === "prop") return { op: "update_section_props", args: { sectionId, props: { [ref.key]: text } } };
  return { op: "update_list_item", args: { sectionId, listKey: ref.listKey, index: ref.index, value: { [ref.key]: text } } };
}

/** What the agent is told about the selection: ids plus the section type and the field's current text. */
export function describeSelection(site: SiteSchema, selection: Selection | null | undefined): string {
  if (!selection) return "none";
  const section = site.sections.find((s) => s.id === selection.sectionId);
  if (!section) return "none";
  const value = selection.field ? fieldValue(section, selection.field) : undefined;
  return JSON.stringify({
    sectionId: section.id,
    type: section.type,
    ...(selection.field && value !== undefined ? { field: selection.field, value: value.length > 80 ? `${value.slice(0, 80)}…` : value } : {}),
  });
}

/** Drop a selection that no longer points at anything (after undo, delete, new site). */
export function validSelection(site: SiteSchema, selection: Selection | null): Selection | null {
  if (!selection) return null;
  const section = site.sections.find((s) => s.id === selection.sectionId);
  if (!section) return null;
  if (selection.field && fieldValue(section, selection.field) === undefined) return { sectionId: section.id };
  return selection;
}
