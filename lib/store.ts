"use client";

import { nanoid } from "nanoid";
import { create } from "zustand";
import { applyOperations as applyOps } from "@/lib/operations";
import { sampleSite } from "@/lib/sample-site";
import type { SiteSchema } from "@/types/site";

export const HISTORY_LIMIT = 50;
const LOG_LIMIT = 200;
const COMMAND_HISTORY = 6;

/** `detail` is a secondary line, e.g. the agent's summary of what changed or the error. */
export type LogEntry = { id: string; text: string; status: "ok" | "error"; time: number; detail?: string };

export type ApplyResult = { ok: true } | { ok: false; error: string };

type EditorState = {
  site: SiteSchema;
  /** Older sites, most recent last. */
  past: SiteSchema[];
  /** Undone sites, the next redo last. */
  future: SiteSchema[];
  canUndo: boolean;
  canRedo: boolean;
  log: LogEntry[];
  /** True while the AI agent is working on a command (drives the preview shimmer). */
  thinking: boolean;
  /** Last commands sent to the agent, oldest first (max 6), for follow-up context. */
  recentCommands: string[];

  /**
   * Validate and apply a batch of operations as ONE history step.
   * All-or-nothing: on any error the site is unchanged and the error is logged.
   * `label` is the log text (e.g. the user's command); defaults to the operation names.
   */
  applyOperations: (ops: readonly unknown[], label?: string, detail?: string) => ApplyResult;
  undo: () => void;
  redo: () => void;
  addLog: (text: string, status: LogEntry["status"], detail?: string) => void;
  setThinking: (thinking: boolean) => void;
  pushCommand: (command: string) => void;
  /** Replace the site and clear history (e.g. loading a project). */
  resetSite: (site: SiteSchema) => void;
};

const flags = (past: SiteSchema[], future: SiteSchema[]) => ({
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
  const addLog = (text: string, status: LogEntry["status"], detail?: string) =>
    set((s) => ({ log: [...s.log, { id: nanoid(8), text, status, time: Date.now(), detail }].slice(-LOG_LIMIT) }));

  return {
    site: sampleSite,
    ...flags([], []),
    log: [],
    thinking: false,
    recentCommands: [],
    addLog,
    setThinking: (thinking) => set({ thinking }),
    pushCommand: (command) =>
      set((s) => ({ recentCommands: [...s.recentCommands, command].slice(-COMMAND_HISTORY) })),

    applyOperations: (ops, label, detail) => {
      const text = label ?? describe(ops);
      if (ops.length === 0) return { ok: true };
      const { site, past } = get();
      try {
        const next = applyOps(site, ops);
        set({ site: next, ...flags([...past, site].slice(-HISTORY_LIMIT), []) });
        addLog(text, "ok", detail);
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        addLog(text, "error", error);
        return { ok: false, error };
      }
    },

    undo: () => {
      const { site, past, future } = get();
      const prev = past.at(-1);
      if (!prev) return;
      set({ site: prev, ...flags(past.slice(0, -1), [...future, site].slice(-HISTORY_LIMIT)) });
    },

    redo: () => {
      const { site, past, future } = get();
      const next = future.at(-1);
      if (!next) return;
      set({ site: next, ...flags([...past, site].slice(-HISTORY_LIMIT), future.slice(0, -1)) });
    },

    resetSite: (site) => set({ site, ...flags([], []) }),
  };
});

// Dev-only console hook for poking at the store before the agent is wired up:
//   __bolsite.getState().applyOperations([{ op: "set_theme", args: { primary: "#2563EB" } }])
if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
  (window as unknown as { __bolsite: typeof useEditorStore }).__bolsite = useEditorStore;
}
