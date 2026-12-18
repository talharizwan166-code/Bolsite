"use client";

import { create } from "zustand";
import type { SiteSchema } from "@/types/site";
import { sampleSite } from "@/lib/sample-site";

/**
 * Editor state. Week 1: just the site.
 * Week 2 adds past/future history, applyOperations, undo/redo and the command log here.
 */
type EditorState = {
  site: SiteSchema;
  setSite: (site: SiteSchema) => void;
};

export const useEditorStore = create<EditorState>()((set) => ({
  site: sampleSite,
  setSite: (site) => set({ site }),
}));
