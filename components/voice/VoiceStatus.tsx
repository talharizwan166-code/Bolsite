"use client";

import { Check, ChevronRight, X } from "lucide-react";
import { runTimings, usePipeline, type PipelineStage } from "@/lib/voice/pipeline";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

const STEPS = [
  { stage: "listening", label: "stepListening", key: "listenMs" },
  { stage: "transcribing", label: "stepTranscribing", key: "transcribeMs" },
  { stage: "thinking", label: "stepThinking", key: "agentMs" },
] as const;

const ORDER: PipelineStage[] = ["listening", "transcribing", "thinking", "applied"];

const fmt = (ms: number | null) => (ms === null ? "" : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);

/**
 * One-line pipeline status: Listening → Transcribing → Thinking → Applied, with the time each finished
 * stage took. Typed commands skip the first two steps.
 */
export function VoiceStatus() {
  const { stage, source, marks, message, runs } = usePipeline();
  const t = useT();
  if (stage === "idle" || !source) return null;

  const timings = runTimings(marks);
  const last = runs.at(-1);
  const current = ORDER.indexOf(stage);
  const steps = source === "typed" ? STEPS.slice(2) : STEPS;

  return (
    <div
      className="flex flex-wrap items-center gap-x-1 gap-y-0.5 border-t px-4 py-1.5 text-[11px] text-muted-foreground tabular-nums"
      data-testid="voice-status"
      data-stage={stage}
      aria-live="polite"
    >
      {steps.map((s, i) => {
        const at = ORDER.indexOf(s.stage);
        const active = stage === s.stage;
        const done = current > at || stage === "applied";
        const ms = timings[s.key];
        return (
          <span key={s.stage} className="inline-flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3 opacity-40" aria-hidden />}
            <span className={cn(active && "font-medium text-brand", done && "text-foreground/80")}>
              {t(s.label)}
              {active && "…"}
            </span>
            {done && ms !== null && <span className="opacity-60">{fmt(ms)}</span>}
          </span>
        );
      })}
      <ChevronRight className="size-3 opacity-40" aria-hidden />
      {stage === "error" ? (
        <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-300" title={message ?? undefined}>
          <X className="size-3" aria-hidden /> {t("stepFailed")}
        </span>
      ) : (
        <span className={cn("inline-flex items-center gap-1", stage === "applied" && "font-medium text-emerald-600 dark:text-emerald-300")}>
          {stage === "applied" && <Check className="size-3" aria-hidden />}
          {t("stepApplied")}
          {stage === "applied" && last && <span className="font-normal opacity-70">· {fmt(last.latencyMs)} {t("total")}</span>}
        </span>
      )}
    </div>
  );
}
