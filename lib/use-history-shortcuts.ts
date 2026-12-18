"use client";

import { useEffect } from "react";
import { useEditorStore } from "@/lib/store";

/**
 * Ctrl/Cmd+Z → undo, Ctrl/Cmd+Shift+Z (or Ctrl+Y) → redo.
 * Skipped while typing in a text field so the field keeps its own native undo.
 */
export function useHistoryShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;

      const key = e.key.toLowerCase();
      const { undo, redo } = useEditorStore.getState();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || (key === "y" && !e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
