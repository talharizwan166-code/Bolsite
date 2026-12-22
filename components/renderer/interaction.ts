import { createContext, useContext } from "react";
import type { Selection } from "@/lib/selection";

/**
 * Editor-only interaction state passed into the renderer through context, so SiteRenderer itself stays a pure
 * function of the site (export and mini previews simply don't provide it).
 */
export type Interaction = {
  selection: Selection | null;
  /** The field being edited inline (double-click), if any. */
  editing: Selection | null;
  onCommit: (text: string) => void;
  onCancel: () => void;
};

export const InteractionContext = createContext<Interaction | null>(null);
/** false on published pages (/s/[slug]): no editor data-* attributes (data-field, data-section-id…). */
export const EditorMarksContext = createContext(true);
/**
 * Where the contact form sends to. null = editor / unpublished export (editor: never submits; export: mailto:).
 * Published pages and exports of published projects set it to the public submissions API.
 */
export const FormEndpointContext = createContext<string | null>(null);
/** true while rendering the exported HTML file (no JavaScript there: interactive parts fall back to links). */
export const ExportContext = createContext(false);
/** The id of the section being rendered (set by SiteRenderer around each section). */
export const SectionIdContext = createContext<string | null>(null);

/** Is this field selected / being edited? Used by Typed. */
export function useFieldState(field: string | undefined) {
  const interaction = useContext(InteractionContext);
  const sectionId = useContext(SectionIdContext);
  if (!interaction || !field || !sectionId) return { selected: false, editing: false, interaction: null };
  const match = (s: Selection | null) => s?.sectionId === sectionId && s.field === field;
  return { selected: match(interaction.selection), editing: match(interaction.editing), interaction };
}
