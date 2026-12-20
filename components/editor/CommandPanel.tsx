"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Clock3, Loader2, MousePointerClick, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { MAX_COMMAND_LENGTH as MAX_LEN, runCommand } from "@/lib/run-command";
import { useEditorStore, type LogEntry } from "@/lib/store";
import { useAgent } from "@/lib/use-agent";
import { useT, type UIKey } from "@/lib/i18n";
import { HistoryTimeline } from "./HistoryTimeline";
import { cn } from "@/lib/utils";

const STATUS: Record<LogEntry["status"], { dot: string; label: UIKey }> = {
  ok: { dot: "bg-emerald-400", label: "statusApplied" },
  error: { dot: "bg-red-400", label: "statusError" },
  question: { dot: "bg-amber-400", label: "statusQuestion" },
};

const EXAMPLES = [
  "Make the heading say Fresh Bakes",
  "Add a gallery section",
  "Change the theme to dark blue",
  "Remove the testimonials",
  "Heading ko bara karo",
];

function formatTime(t: number) {
  return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Voice tab: command log (or history timeline) and the typed command box. The mic lives in LeftPanel, below
 * the tabs, so it works on every tab. Every command goes through runCommand(); the log shows what changed or why it failed.
 */
export function CommandPanel() {
  const [value, setValue] = useState("");
  const pending = useEditorStore((s) => s.pendingCommand);
  const [view, setView] = useState<"log" | "history">("log");
  const steps = useEditorStore((s) => s.past.length + s.future.length);
  const log = useEditorStore((s) => s.log);
  const { thinking } = useAgent();
  const t = useT();
  const selection = useEditorStore((s) => s.selection);
  const selectedType = useEditorStore((s) => s.site.sections.find((x) => x.id === s.selection?.sectionId)?.type);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  // "/" focuses the command box from anywhere (unless already typing somewhere).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [log.length, pending]);

  const run = (command: string) => runCommand(command);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!value.trim() || thinking) return;
    const text = value;
    setValue("");
    await run(text);
    inputRef.current?.focus();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Log / History switch */}
      <div role="tablist" aria-label="Voice view" className="flex shrink-0 gap-1 border-b px-3 py-1.5">
        {(["log", "history"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={cn(
              "rounded-md px-2.5 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground",
              view === v && "bg-secondary text-foreground",
            )}
          >
            {v === "log" ? t("log") : `${t("history")}${steps ? ` · ${steps}` : ""}`}
          </button>
        ))}
      </div>

      {/* Log */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {view === "history" ? (
          <HistoryTimeline />
        ) : log.length === 0 && !pending ? (
          <EmptyState onPick={(t) => { setValue(t); inputRef.current?.focus(); }} />
        ) : (
          <ol className="flex flex-col gap-2" aria-label="Command log" aria-live="polite">
            <AnimatePresence initial={false}>
              {log.map((entry) => (
                <motion.li
                  key={entry.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("rounded-lg border bg-card/60 p-3", entry.status === "error" && "border-red-500/30 dark:border-red-400/30")}
                >
                  <p dir="auto" className="text-[13px] leading-snug break-words">{entry.text}</p>
                  {entry.status === "question" && <span className="sr-only">Question:</span>}
                  {entry.detail && (
                    <p
                      className={cn(
                        "mt-1 text-[12px] leading-snug break-words",
                        entry.status === "error" ? "text-red-600 dark:text-red-300/90" : entry.status === "question" ? "text-foreground/90" : "text-muted-foreground",
                      )}
                    >
                      {entry.detail}
                    </p>
                  )}
                  {entry.options && entry.options.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t("answerOptions")}>
                      {entry.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={thinking}
                          onClick={() => void run(opt)}
                          className="rounded-full border border-amber-500/40 bg-amber-400/15 px-2.5 py-1 text-[12px] text-amber-900 transition-colors hover:bg-amber-400/25 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100 dark:hover:bg-amber-400/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cn("size-1.5 rounded-full", STATUS[entry.status].dot)} />
                      {t(STATUS[entry.status].label)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock3 className="size-3" aria-hidden />
                      {formatTime(entry.time)}
                    </span>
                  </div>
                </motion.li>
              ))}
              {pending && (
                <motion.li
                  key="pending"
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-lg border border-brand/30 bg-card/60 p-3"
                >
                  <p dir="auto" className="text-[13px] leading-snug break-words">{pending}</p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-brand" role="status">
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                    Thinking
                    <span className="thinking-dots -ms-1" aria-hidden>
                      <span>.</span>
                      <span>.</span>
                      <span>.</span>
                    </span>
                  </p>
                </motion.li>
              )}
            </AnimatePresence>
            <div ref={listEndRef} />
          </ol>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={submit} className="shrink-0 border-t p-3">
        {selection && selectedType && (
          <div className="mb-2 flex items-start gap-2 rounded-lg border border-brand/30 bg-brand/10 px-2.5 py-2 text-[12px]" data-testid="selection-hint">
            <MousePointerClick className="mt-px size-3.5 shrink-0 text-brand" aria-hidden />
            <span className="min-w-0 flex-1">{t("selectedHint", { target: selection.field ? `${selectedType} › ${selection.field}` : selectedType })}</span>
            <button type="button" aria-label="Clear selection" onClick={() => useEditorStore.getState().select(null)} className="text-muted-foreground hover:text-foreground">
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        )}
        <div className="group rounded-xl border bg-background/60 transition-colors focus-within:border-brand/60 focus-within:ring-3 focus-within:ring-brand/15">
          <textarea
            ref={inputRef}
            value={value}
            maxLength={MAX_LEN}
            rows={2}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) void submit(e);
            }}
            placeholder={t("placeholder")}
            aria-label={t("command")}
            className="block max-h-40 min-h-[52px] w-full resize-none bg-transparent px-3.5 pt-3 text-sm outline-none placeholder:text-muted-foreground/70"
          />
          <div className="flex items-center justify-end px-2 pb-2">
            <div className="flex items-center gap-2">
              <span className={cn("text-[11px] tabular-nums text-muted-foreground/60", value.length > MAX_LEN * 0.9 && "text-amber-600 dark:text-amber-300")}>
                {value.length > 0 && `${value.length}/${MAX_LEN}`}
              </span>
              <Button
                type="submit"
                size="icon-sm"
                aria-label={t("send")}
                disabled={!value.trim() || thinking}
                className="rounded-lg bg-brand-fill text-brand-foreground hover:bg-brand-fill/85"
              >
                <ArrowUp />
              </Button>
            </div>
          </div>
        </div>
        <p className="mt-2 px-1 text-[11px] text-muted-foreground/70">
          <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">Enter</kbd> {t("keysSend")} ·{" "}
          <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">/</kbd> {t("keysFocus")} · {t("keysHold")}{" "}
          <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">Space</kbd> {t("keysTalk")}
        </p>
      </form>

    </div>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center px-3 pt-6 text-center">
      <div className="relative mb-5 grid size-14 place-items-center rounded-2xl border bg-card">
        <Sparkles className="size-6 text-brand" aria-hidden />
        <span className="absolute inset-0 -z-10 rounded-2xl bg-brand/25 blur-xl" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold">{t("emptyTitle")}</h3>
      <p className="mt-1.5 max-w-[250px] text-[13px] leading-relaxed text-muted-foreground">
        {t("emptyText")}
      </p>
      <div className="mt-6 flex w-full flex-col gap-1.5">
        <p className="mb-1 text-start text-[11px] font-medium tracking-wide text-muted-foreground/70 uppercase">{t("try")}</p>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => onPick(ex)}
            className="rounded-lg border border-transparent bg-muted/50 px-3 py-2 text-start text-[13px] text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span dir="auto">“{ex}”</span>
          </button>
        ))}
      </div>
    </div>
  );
}
