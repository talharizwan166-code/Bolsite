"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Clock3, Command, Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { MicButton } from "@/components/voice/MicButton";
import { VoiceSettings } from "@/components/voice/VoiceSettings";
import { VoiceStatus } from "@/components/voice/VoiceStatus";
import { useSettings } from "@/lib/settings";
import { MAX_COMMAND_LENGTH as MAX_LEN, runCommand } from "@/lib/run-command";
import { useEditorStore, type LogEntry } from "@/lib/store";
import { useAgent } from "@/lib/use-agent";
import { HistoryTimeline } from "./HistoryTimeline";
import { cn } from "@/lib/utils";

const STATUS: Record<LogEntry["status"], { dot: string; label: string }> = {
  ok: { dot: "bg-emerald-400", label: "Applied" },
  error: { dot: "bg-red-400", label: "Not applied, site unchanged" },
  question: { dot: "bg-amber-400", label: "Needs your answer" },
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
 * Left panel: command log, typed command box and push-to-talk mic.
 * Typed and spoken commands both go to /api/agent through run() (useAgent); the log shows each command
 * with what the agent changed or why it failed.
 */
export function CommandPanel() {
  const [value, setValue] = useState("");
  const pending = useEditorStore((s) => s.pendingCommand);
  const [view, setView] = useState<"log" | "history">("log");
  const steps = useEditorStore((s) => s.past.length + s.future.length);
  const log = useEditorStore((s) => s.log);
  const voiceEngine = useSettings((s) => s.voiceEngine);
  const voiceLanguage = useSettings((s) => s.voiceLanguage);
  const { thinking } = useAgent();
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

  const run = (command: string, spoken = false) => runCommand(command, { spoken });

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!value.trim() || thinking) return;
    const text = value;
    setValue("");
    await run(text);
    inputRef.current?.focus();
  };

  return (
    <aside className="flex min-h-0 flex-1 flex-col border-t bg-sidebar lg:w-[360px] lg:shrink-0 lg:border-t-0 lg:border-r">
      {/* Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b px-4">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold">
          <Command className="size-3.5 text-muted-foreground" aria-hidden />
          Command
        </h2>
        <div className="flex items-center gap-1.5">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
            thinking
              ? "border-brand/30 bg-brand/10 text-brand"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300",
          )}
        >
          {thinking && <Loader2 className="size-2.5 animate-spin" aria-hidden />}
          {thinking ? "Thinking" : "Agent ready"}
        </span>
        <VoiceSettings />
        </div>
      </div>

      {/* Log / History switch */}
      <div role="tablist" aria-label="Left panel view" className="flex shrink-0 gap-1 border-b px-3 py-1.5">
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
            {v === "log" ? "Log" : `History${steps ? ` · ${steps}` : ""}`}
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
                  <p className="text-[13px] leading-snug break-words">{entry.text}</p>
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
                    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Answer options">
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
                      {STATUS[entry.status].label}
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
                  <p className="text-[13px] leading-snug break-words">{pending}</p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-brand" role="status">
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                    Thinking
                    <span className="thinking-dots -ml-1" aria-hidden>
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
            placeholder="Describe a change… e.g. “make the logo bigger”"
            aria-label="Command"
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
                aria-label="Send command"
                disabled={!value.trim() || thinking}
                className="rounded-lg bg-brand text-brand-foreground hover:bg-brand/85"
              >
                <ArrowUp />
              </Button>
            </div>
          </div>
        </div>
        <p className="mt-2 px-1 text-[11px] text-muted-foreground/70">
          <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">Enter</kbd> to send ·{" "}
          <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">/</kbd> to focus · hold{" "}
          <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">Space</kbd> to talk
        </p>
      </form>

      <VoiceStatus />
      <MicButton busy={thinking} engine={voiceEngine} language={voiceLanguage} onTranscript={(text) => void run(text, true)} />
    </aside>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center px-3 pt-6 text-center">
      <div className="relative mb-5 grid size-14 place-items-center rounded-2xl border bg-card">
        <Sparkles className="size-6 text-brand" aria-hidden />
        <span className="absolute inset-0 -z-10 rounded-2xl bg-brand/25 blur-xl" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold">Tell BolSite what to change</h3>
      <p className="mt-1.5 max-w-[250px] text-[13px] leading-relaxed text-muted-foreground">
        Hold the mic (or Space) and speak, or type a command. The AI agent edits the site live.
      </p>
      <div className="mt-6 flex w-full flex-col gap-1.5">
        <p className="mb-1 text-left text-[11px] font-medium tracking-wide text-muted-foreground/70 uppercase">Try</p>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => onPick(ex)}
            className="rounded-lg border border-transparent bg-muted/50 px-3 py-2 text-left text-[13px] text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            “{ex}”
          </button>
        ))}
      </div>
    </div>
  );
}
