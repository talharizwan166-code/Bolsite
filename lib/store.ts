"use client";

import { nanoid } from "nanoid";
import { create } from "zustand";
import { focusAfter, HISTORY_LENGTH, type HistoryEntry } from "@/lib/context";
import { applyOperations as applyOps } from "@/lib/operations";
import { validSelection, type Selection } from "@/lib/selection";
import type { AgentAction } from "@/lib/tools";
import { sampleSite } from "@/lib/sample-site";
import type { SiteSchema } from "@/types/site";

export const HISTORY_LIMIT = 50;
const LOG_LIMIT = 200;
/**
 * `detail` is a secondary line, e.g. the agent's summary of what changed or the error.
 * `options` are the answers to a clarification question, shown as clickable chips.
 */
export type LogEntry = {
  id: string;
  text: string;
  status: "ok" | "error" | "question";
  time: number;
  detail?: string;
  options?: string[];
};

export type ApplyResult = { ok: true } | { ok: false; error: string };

/**
 * One undoable step. In `past`, `site` is the site BEFORE the step; in `future`, the site AFTER it
 * (what redo restores). `label` is the command that made the change.
 */
export type HistoryStep = { id: string; site: SiteSchema; label: string; time: number };

type EditorState = {
  site: SiteSchema;
  /** Applied steps, most recent last. */
  past: HistoryStep[];
  /** Undone steps, the next redo last. */
  future: HistoryStep[];
  canUndo: boolean;
  canRedo: boolean;
  log: LogEntry[];
  /** True while the AI agent is working on a command (drives the preview shimmer). */
  thinking: boolean;
  /** The command currently being worked on, shown as pending in the log. */
  pendingCommand: string | null;
  /** Last commands sent to the agent with what they did, oldest first (max 6), for follow-up context. */
  recentCommands: HistoryEntry[];
  /** The section the last edit touched; "make it bigger" refers to it when nothing is selected. */
  lastEditedSectionId: string | null;
  /** What the user clicked in the preview (section, optionally one text field). */
  selection: Selection | null;
  /** The text field being edited inline (double-click). */
  editing: Selection | null;
  select: (selection: Selection | null) => void;
  setEditing: (editing: Selection | null) => void;

  /**
   * Validate and apply a batch of operations as ONE history step.
   * All-or-nothing: on any error the site is unchanged and the error is logged.
   * `label` is the log text (e.g. the user's command); defaults to the operation names.
   */
  applyOperations: (ops: readonly unknown[], label?: string, detail?: string) => ApplyResult;
  undo: () => void;
  redo: () => void;
  /** Undo every step applied after `stepId` (so that step is the latest), or everything for "start". */
  undoTo: (stepId: string | "start") => void;
  addLog: (text: string, status: LogEntry["status"], detail?: string, options?: string[]) => void;
  setThinking: (thinking: boolean) => void;
  setPendingCommand: (command: string | null) => void;
  pushCommand: (entry: HistoryEntry) => void;
  /** Replace the site and clear history (e.g. loading a project). */
  resetSite: (site: SiteSchema) => void;
};

const flags = (past: HistoryStep[], future: HistoryStep[]) => ({
  past,
  future,
  canUndo: past.length > 0,
  canRedo: future.length > 0,
});

function describe(ops: readonly unknown[]): string {
  const names = ops.map((o) =>
    typeof o === "object" && o !== null && "op" in o ? String((o as { op: unknown }).op) : "unknown",
  );
  return names.join(", ").replaceAll("_", " ") || "no-op";
}

export const useEditorStore = create<EditorState>()((set, get) => {
  const addLog = (text: string, status: LogEntry["status"], detail?: string, options?: string[]) =>
    set((s) => ({ log: [...s.log, { id: nanoid(8), text, status, time: Date.now(), detail, options }].slice(-LOG_LIMIT) }));

  return {
    site: sampleSite,
    ...flags([], []),
    log: [],
    thinking: false,
    pendingCommand: null,
    recentCommands: [],
    lastEditedSectionId: null,
    selection: null,
    editing: null,
    select: (selection) => set({ selection, editing: null }),
    setEditing: (editing) => set({ editing, ...(editing ? { selection: editing } : {}) }),
    addLog,
    setThinking: (thinking) => set({ thinking }),
    setPendingCommand: (pendingCommand) => set({ pendingCommand }),
    pushCommand: (entry) => set((s) => ({ recentCommands: [...s.recentCommands, entry].slice(-HISTORY_LENGTH) })),

    applyOperations: (ops, label, detail) => {
      const text = label ?? describe(ops);
      if (ops.length === 0) return { ok: true };
      const { site, past, lastEditedSectionId } = get();
      try {
        const next = applyOps(site, ops);
        const focus = focusAfter(ops as AgentAction[], site, next, lastEditedSectionId);
        const step: HistoryStep = { id: nanoid(8), site, label: text, time: Date.now() };
        set({
          site: next,
          ...flags([...past, step].slice(-HISTORY_LIMIT), []),
          lastEditedSectionId: focus === undefined ? lastEditedSectionId : focus,
        });
        addLog(text, "ok", detail);
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        addLog(text, "error", error);
        return { ok: false, error };
      }
    },

    undo: () => get().undoTo(get().past.at(-2)?.id ?? "start"),

    redo: () => {
      const { site, past, future } = get();
      const next = future.at(-1);
      if (!next) return;
      set({ site: next.site, ...flags([...past, { ...next, site }].slice(-HISTORY_LIMIT), future.slice(0, -1)) });
    },

    undoTo: (stepId) => {
      const { site, past, future } = get();
      const keep = stepId === "start" ? 0 : past.findIndex((s) => s.id === stepId) + 1;
      if (keep <= 0 && stepId !== "start") return;
      if (keep >= past.length) return;
      // Walk back one step at a time so every undone step lands on the redo stack with its "after" site.
      let current = site;
      const redo = [...future];
      for (let i = past.length - 1; i >= keep; i--) {
        redo.push({ ...past[i], site: current });
        current = past[i].site;
      }
      set({ site: current, ...flags(past.slice(0, keep), redo.slice(-HISTORY_LIMIT)) });
    },

    resetSite: (site) => set({ site, ...flags([], []), lastEditedSectionId: null, recentCommands: [] }),
  };
});

// A selection must always point at something that exists (after undo, delete, a new site…).
useEditorStore.subscribe((state, prev) => {
  if (state.site === prev.site) return;
  const selection = validSelection(state.site, state.selection);
  const editing = validSelection(state.site, state.editing);
  if (selection !== state.selection || editing !== state.editing) useEditorStore.setState({ selection, editing: editing?.field ? editing : null });
});

// Dev-only console hook for poking at the store before the agent is wired up:
//   __bolsite.getState().applyOperations([{ op: "set_theme", args: { primary: "#2563EB" } }])
if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
  (window as unknown as { __bolsite: typeof useEditorStore }).__bolsite = useEditorStore;
}
