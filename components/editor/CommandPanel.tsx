"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Clock3, Command, Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { MicButton } from "@/components/voice/MicButton";
import { VoiceSettings } from "@/components/voice/VoiceSettings";
import { VoiceStatus } from "@/components/voice/VoiceStatus";
import { useSettings } from "@/lib/settings";
import { usePipeline } from "@/lib/voice/pipeline";
import { useEditorStore, type LogEntry } from "@/lib/store";
import { useAgent } from "@/lib/use-agent";
import { cn } from "@/lib/utils";

const STATUS: Record<LogEntry["status"], { dot: string; label: string }> = {
  ok: { dot: "bg-emerald-400", label: "Applied" },
  error: { dot: "bg-red-400", label: "Not applied, site unchanged" },
};

const EXAMPLES = [
  "Make the heading say Fresh Bakes",
  "Add a gallery section",
  "Change the theme to dark blue",
  "Remove the testimonials",
  "Heading ko bara karo",
];

const MAX_LEN = 500;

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
  const [pending, setPending] = useState<string | null>(null);
  const log = useEditorStore((s) => s.log);
  const voiceEngine = useSettings((s) => s.voiceEngine);
  const voiceLanguage = useSettings((s) => s.voiceLanguage);
  const { send, thinking } = useAgent();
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

  /**
   * Send one command (typed or spoken) and show it as pending in the log until the agent answers.
   * Spoken commands continue the pipeline run the mic started; typed ones start a new run at "Thinking".
   */
  const run = async (command: string, spoken = false) => {
    const pipeline = usePipeline.getState();
    const text = command.trim().slice(0, MAX_LEN);
    if (!text || thinking) {
      if (spoken) pipeline.cancel();
      return;
    }
    if (spoken) pipeline.mark("thinking");
    else pipeline.begin("typed", "thinking");
    setPending(text);
    const outcome = await send(text);
    setPending(null);
    if (outcome === "skipped") pipeline.cancel();
    else pipeline.finish(outcome !== "error");
  };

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
              : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
          )}
        >
          {thinking && <Loader2 className="size-2.5 animate-spin" aria-hidden />}
          {thinking ? "Thinking" : "Agent ready"}
        </span>
        <VoiceSettings />
        </div>
      </div>

      {/* Log */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {log.length === 0 && !pending ? (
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
                  className={cn("rounded-lg border bg-card/60 p-3", entry.status === "error" && "border-red-400/30")}
                >
                  <p className="text-[13px] leading-snug break-words">{entry.text}</p>
                  {entry.detail && (
                    <p
                      className={cn(
                        "mt-1 text-[12px] leading-snug break-words",
                        entry.status === "error" ? "text-red-300/90" : "text-muted-foreground",
                      )}
                    >
                      {entry.detail}
                    </p>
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
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-brand">
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                    Thinking…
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
              <span className={cn("text-[11px] tabular-nums text-muted-foreground/60", value.length > MAX_LEN * 0.9 && "text-amber-300")}>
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
