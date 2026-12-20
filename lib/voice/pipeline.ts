import { create } from "zustand";

/**
 * Timing of one command through the voice pipeline: Listening → Transcribing → Thinking → Applied.
 * Typed commands start at Thinking. Every finished run is kept (last 50) so the editor can show the
 * average latency per engine (useful numbers for the FYP report).
 */

export type PipelineSource = "browser" | "whisper" | "typed";
export type PipelineStage = "idle" | "listening" | "transcribing" | "thinking" | "applied" | "error";
type Mark = "listening" | "transcribing" | "thinking" | "done";

export type PipelineRun = {
  source: PipelineSource;
  ok: boolean;
  listenMs: number | null;
  transcribeMs: number | null;
  agentMs: number | null;
  /** From releasing the mic (or pressing Enter) until the edit is applied: the latency the user waits. */
  latencyMs: number;
};

type PipelineState = {
  stage: PipelineStage;
  source: PipelineSource | null;
  marks: Partial<Record<Mark, number>>;
  message: string | null;
  runs: PipelineRun[];
  begin: (source: PipelineSource, stage: "listening" | "thinking") => void;
  mark: (stage: "transcribing" | "thinking") => void;
  finish: (ok: boolean, message?: string) => void;
  /** Drop the current run without recording it (e.g. an empty tap). */
  cancel: (message?: string) => void;
};

const RUN_LIMIT = 50;
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

const span = (a?: number, b?: number) => (a !== undefined && b !== undefined ? Math.round(b - a) : null);

/** Stage durations from the marks of a run (null for stages it skipped). */
export function runTimings(marks: Partial<Record<Mark, number>>) {
  return {
    listenMs: span(marks.listening, marks.transcribing),
    transcribeMs: span(marks.transcribing, marks.thinking),
    agentMs: span(marks.thinking, marks.done),
  };
}

export const usePipeline = create<PipelineState>()((set, get) => ({
  stage: "idle",
  source: null,
  marks: {},
  message: null,
  runs: [],

  begin: (source, stage) => set({ source, stage, marks: { [stage]: now() }, message: null }),

  mark: (stage) => {
    const { source, marks } = get();
    if (!source) return;
    set({ stage, marks: { ...marks, [stage]: now() } });
  },

  finish: (ok, message) => {
    const { source, marks, runs } = get();
    if (!source) return;
    const done = now();
    const all = { ...marks, done };
    const t = runTimings(all);
    const startedWaiting = all.transcribing ?? all.thinking ?? done;
    const run: PipelineRun = { source, ok, ...t, latencyMs: Math.round(done - startedWaiting) };
    set({ stage: ok ? "applied" : "error", marks: all, message: message ?? null, runs: [...runs, run].slice(-RUN_LIMIT) });
    if (process.env.NODE_ENV === "development") console.info("[pipeline]", run);
  },

  // With a message the run shows as failed (keeping its marks); without one it simply disappears.
  cancel: (message) =>
    set((s) =>
      message
        ? { stage: "error", message, marks: { ...s.marks, done: now() } }
        : { stage: "idle", source: null, marks: {}, message: null },
    ),
}));

/** Average latency (ms) of the last `n` successful runs of one source, or null if there are none. */
export function averageLatency(runs: readonly PipelineRun[], source: PipelineSource, n = 5): number | null {
  const recent = runs.filter((r) => r.source === source && r.ok).slice(-n);
  if (!recent.length) return null;
  return Math.round(recent.reduce((sum, r) => sum + r.latencyMs, 0) / recent.length);
}
