"use client";

import { AnimatePresence, motion } from "framer-motion";
import { History, Redo2, Undo2 } from "lucide-react";
import { useEditorStore, type HistoryStep } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/**
 * Every undoable step, newest first: the command, when it ran, and "Undo to here" (undo everything after it).
 * Undone steps stay listed (faded) until a new edit replaces them; Redo brings them back one by one.
 */
export function HistoryTimeline() {
  const past = useEditorStore((s) => s.past);
  const future = useEditorStore((s) => s.future);
  const undoTo = useEditorStore((s) => s.undoTo);
  const redo = useEditorStore((s) => s.redo);
  const t = useT();

  if (!past.length && !future.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 pt-10 text-center text-[13px] text-muted-foreground">
        <History className="size-5 opacity-60" aria-hidden />
        {t("historyEmpty")}
      </div>
    );
  }

  // future holds the next redo last, so reversed it reads oldest-undone at the bottom.
  const undone = [...future];
  const applied = [...past].reverse();

  return (
    <ol className="relative flex flex-col gap-1.5 ps-4" aria-label="History timeline">
      <span aria-hidden className="absolute top-2 bottom-2 start-[5px] w-px bg-border" />
      <AnimatePresence initial={false}>
        {undone.map((step, i) => (
          <Row key={`f-${step.id}`} step={step} state="undone">
            {i === undone.length - 1 && (
              <button type="button" onClick={redo} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground">
                <Redo2 className="size-3" aria-hidden /> {t("redo")}
              </button>
            )}
          </Row>
        ))}
        {applied.map((step, i) => (
          <Row key={`p-${step.id}`} step={step} state={i === 0 ? "current" : "applied"}>
            {i > 0 && (
              <button
                type="button"
                onClick={() => undoTo(step.id)}
                aria-label={`${t("undoToHere")}: ${step.label}`}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Undo2 className="size-3" aria-hidden /> {t("undoToHere")}
              </button>
            )}
          </Row>
        ))}
      </AnimatePresence>
      <li className="relative flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[12px] text-muted-foreground">
        <span aria-hidden className="absolute top-1/2 -start-[14px] size-2 -translate-y-1/2 rounded-full border bg-background" />
        <span>{t("start")}</span>
        {past.length > 0 && (
          <button
            type="button"
            onClick={() => undoTo("start")}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] hover:bg-muted hover:text-foreground"
          >
            <Undo2 className="size-3" aria-hidden /> {t("undoAll")}
          </button>
        )}
      </li>
    </ol>
  );
}

function Row({ step, state, children }: { step: HistoryStep; state: "current" | "applied" | "undone"; children?: React.ReactNode }) {
  const t = useT();
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: state === "undone" ? 0.5 : 1, x: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      data-state={state}
      className={cn("relative rounded-lg border bg-card/60 px-3 py-2", state === "current" && "border-brand/40")}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-3 -start-[14px] size-2 rounded-full",
          state === "current" ? "bg-brand shadow-[0_0_8px] shadow-brand/70" : state === "applied" ? "bg-muted-foreground/60" : "border bg-background",
        )}
      />
      <p dir="auto" className={cn("text-[13px] leading-snug break-words", state === "undone" && "line-through decoration-muted-foreground/50")}>{step.label}</p>
      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
        <span>
          {time(step.time)}
          {state === "current" && <span className="ms-1.5 text-brand">· {t("current")}</span>}
          {state === "undone" && <span className="ms-1.5">· {t("undone")}</span>}
        </span>
        {children}
      </div>
    </motion.li>
  );
}
