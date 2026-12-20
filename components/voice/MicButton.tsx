"use client";

import { AnimatePresence, motion, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { Mic, MicOff } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useAudioLevel } from "@/lib/voice/useAudioLevel";
import { useSpeechRecognition } from "@/lib/voice/useSpeechRecognition";
import { isTextInput, toSpeechError, type SpeechError } from "@/lib/voice/speech-utils";
import { cn } from "@/lib/utils";

const TAP_MS = 350; // a press shorter than this with no words is a tap: remind the user to hold
const BARS = [0.55, 0.8, 1, 0.8, 0.55];

type Props = {
  /** Receives the final transcript when the user lets go (never empty). */
  onTranscript: (text: string) => void;
  /** True while the agent is busy: the mic can't start a new command. */
  busy?: boolean;
  /** BCP-47 recognition language. */
  lang?: string;
};

/**
 * Push-to-talk mic: hold the button (or hold Space when no text field is focused), speak, let go.
 * Shows a pulsing ring, a live level meter and the transcript (interim greyed, final full contrast).
 */
export function MicButton({ onTranscript, busy = false, lang = "en-US" }: Props) {
  const pressedAt = useRef(0);
  const reduceMotion = useReducedMotion();

  const reportError = useCallback((err: SpeechError) => {
    if (err.code === "aborted") return;
    if (err.code === "no-speech") toast.info(err.message, { id: "mic-no-speech" });
    else toast.error(err.message, { id: `mic-${err.code}` });
  }, []);

  const speech = useSpeechRecognition({
    lang,
    onError: reportError,
    onEnd: (text) => {
      if (text) onTranscript(text);
      else if (Date.now() - pressedAt.current < TAP_MS)
        toast.info("Hold the mic button (or Space) while you speak, then let go.", { id: "mic-tap" });
      else toast.info("I didn't catch that. Try again a little louder.", { id: "mic-empty" });
    },
  });
  const { supported, listening, audioStarted, stopping, start, stop } = speech;

  // The meter opens its own stream, only once recognition already has the mic (audiostart) and until the user lets go.
  // If *that* stream is denied, stop recognition too and explain once.
  const level = useAudioLevel(listening && audioStarted && !stopping, (name) => {
    const err = toSpeechError(name);
    if (err.code === "not-allowed" || err.code === "audio-capture") {
      stop();
      reportError(err);
    }
  });

  const canStart = supported === true && !busy;
  const press = useCallback(() => {
    if (!canStart || listening) return;
    pressedAt.current = Date.now();
    start();
  }, [canStart, listening, start]);

  // Hold Space to talk, unless a text field has focus (then Space types a space).
  // Subscribed once; the latest press/stop are read through a ref so a re-render mid-hold can't lose the keyup.
  const actions = useRef({ press, stop });
  useEffect(() => {
    actions.current = { press, stop };
  });
  useEffect(() => {
    let holding = false;
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey || isTextInput(document.activeElement)) return;
      e.preventDefault(); // no page scroll, no "click" on a focused button
      if (e.repeat || holding) return;
      holding = true;
      actions.current.press();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !holding) return;
      e.preventDefault();
      holding = false;
      actions.current.stop();
    };
    const blur = () => {
      if (!holding) return;
      holding = false;
      actions.current.stop();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  if (supported === false) return <UnsupportedNotice />;

  const hint = stopping ? "Finishing…" : listening ? "Listening… let go to send" : busy ? "Agent is working…" : "Hold to talk, or hold Space";

  return (
    <div className="shrink-0 border-t px-3 pt-3 pb-4" data-testid="voice-panel">
      {/* Live transcript */}
      <div className="mb-3 min-h-[44px] rounded-lg border border-dashed bg-background/40 px-3 py-2 text-[13px] leading-snug" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {listening ? (
            <motion.p key="live" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-testid="voice-transcript">
              {speech.finalText && <span className="text-foreground">{speech.finalText} </span>}
              {speech.interimText && <span className="text-muted-foreground/70 italic">{speech.interimText}</span>}
              {!speech.finalText && !speech.interimText && <span className="text-muted-foreground/60">Listening…</span>}
            </motion.p>
          ) : (
            <motion.p key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-muted-foreground/60">
              Say something like “make the logo bigger”.
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-center gap-4">
        <LevelMeter level={level} active={listening} />
        <div className="relative">
          {listening && !reduceMotion && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full bg-brand/40"
              initial={{ scale: 1, opacity: 0.6 }}
              animate={{ scale: 1.7, opacity: 0 }}
              transition={{ duration: 1.3, repeat: Infinity, ease: "easeOut" }}
            />
          )}
          {listening && <LevelRing level={level} />}
          <button
            type="button"
            aria-label={listening ? "Listening, release to send" : "Hold to talk"}
            aria-pressed={listening}
            disabled={!canStart}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              press();
            }}
            onPointerUp={stop}
            onPointerCancel={stop}
            onLostPointerCapture={stop}
            onContextMenu={(e) => e.preventDefault()}
            className={cn(
              "relative grid size-16 touch-none place-items-center rounded-full border transition-[background-color,box-shadow,transform] duration-150 select-none focus-visible:ring-3 focus-visible:ring-brand/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              listening
                ? "scale-105 border-brand bg-brand text-brand-foreground shadow-[0_0_32px_-4px] shadow-brand/70"
                : "bg-card text-foreground hover:border-brand/50 hover:bg-brand/10",
            )}
          >
            <Mic className="size-6" aria-hidden />
          </button>
        </div>
        <LevelMeter level={level} active={listening} />
      </div>

      <p className={cn("mt-4 text-center text-[11px]", listening ? "text-brand" : "text-muted-foreground/70")}>{hint}</p>
    </div>
  );
}

/** A ring hugging the button that swells with loudness. */
function LevelRing({ level }: { level: MotionValue<number> }) {
  const scale = useTransform(level, (l) => 1 + l * 0.3);
  return (
    <motion.span
      aria-hidden
      style={{ scale }}
      className="pointer-events-none absolute inset-0 rounded-full border-2 border-brand/60"
    />
  );
}

/** Five bars that rise with the mic level (centre bar most sensitive). */
function LevelMeter({ level, active }: { level: MotionValue<number>; active: boolean }) {
  return (
    <div className="flex h-8 items-center gap-[3px]" aria-hidden>
      {BARS.map((weight, i) => (
        <Bar key={i} level={level} weight={weight} active={active} />
      ))}
    </div>
  );
}

function Bar({ level, weight, active }: { level: MotionValue<number>; weight: number; active: boolean }) {
  const scaleY = useTransform(level, (l) => 0.15 + Math.min(1, l * weight * 1.4) * 0.85);
  return (
    <motion.span
      style={{ scaleY }}
      className={cn("block h-full w-[3px] origin-center rounded-full transition-colors", active ? "bg-brand" : "bg-muted-foreground/25")}
    />
  );
}

function UnsupportedNotice() {
  return (
    <div className="shrink-0 border-t px-3 py-3" role="note" data-testid="voice-unsupported">
      <div className="flex gap-3 rounded-lg border bg-card/60 p-3">
        <MicOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Voice isn’t available in this browser.</span> For instant voice input
          open BolSite in Chrome or Edge. You can still type commands above. An accurate voice mode that works in every
          browser is on its way.
        </p>
      </div>
    </div>
  );
}
