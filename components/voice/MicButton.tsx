"use client";

import { AnimatePresence, motion, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { Loader2, Mic, MicOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { browserLang, effectiveEngine, whisperLang, type VoiceEngine, type VoiceLanguage } from "@/lib/voice/audio";
import { usePipeline } from "@/lib/voice/pipeline";
import { transcribe, TranscribeError } from "@/lib/voice/transcribe-client";
import { useAudioLevel } from "@/lib/voice/useAudioLevel";
import { useRecorder } from "@/lib/voice/useRecorder";
import { useSpeechRecognition } from "@/lib/voice/useSpeechRecognition";
import { spaceIsTaken, toSpeechError, type SpeechError } from "@/lib/voice/speech-utils";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { useVoiceBus } from "@/lib/voice/voice-bus";

const TAP_MS = 350; // a press shorter than this with no words is a tap: remind the user to hold
const BARS = [0.55, 0.8, 1, 0.8, 0.55];

type Props = {
  /** Receives the final transcript when the user lets go (never empty). */
  onTranscript: (text: string) => void;
  /** True while the agent is busy: the mic can't start a new command. */
  busy?: boolean;
  /** Preferred engine; falls back to the other one if this browser can't do it. */
  engine?: VoiceEngine;
  language?: VoiceLanguage;
  /** "panel" (default): transcript box, meters and hint. "fab": one floating round button for phones. */
  variant?: "panel" | "fab";
};

/**
 * Push-to-talk mic: hold the button (or hold Space when no text field is focused), speak, let go.
 * Browser engine: Web Speech API, live interim text. Whisper engine: record → /api/transcribe → text.
 * Each press is timed through the pipeline store (Listening → Transcribing → Thinking → Applied).
 */
export function MicButton({ onTranscript, busy = false, engine = "browser", language = "en", variant = "panel" }: Props) {
  const pressedAt = useRef(0);
  const reduceMotion = useReducedMotion();
  const t = useT();
  const pipeline = usePipeline;
  const [transcribing, setTranscribing] = useState(false);
  const [lastHeard, setLastHeard] = useState("");

  const reportError = useCallback((err: SpeechError) => {
    if (err.code === "aborted") return;
    if (err.code === "no-speech") toast.info(err.message, { id: "mic-no-speech" });
    else toast.error(err.message, { id: `mic-${err.code}` });
  }, []);

  const emptyPress = useCallback(() => {
    pipeline.getState().cancel();
    if (Date.now() - pressedAt.current < TAP_MS)
      toast.info("Hold the mic button (or Space) while you speak, then let go.", { id: "mic-tap" });
    else toast.info("I didn't catch that. Try again a little louder.", { id: "mic-empty" });
  }, [pipeline]);

  const deliver = useCallback(
    (text: string) => {
      setLastHeard(text);
      onTranscript(text);
    },
    [onTranscript],
  );

  /* Browser engine ---------------------------------------------------- */
  const speech = useSpeechRecognition({
    lang: browserLang(language),
    onError: (err) => {
      pipeline.getState().cancel();
      reportError(err);
    },
    onEnd: (text) => (text ? deliver(text) : emptyPress()),
  });

  /* Whisper engine ---------------------------------------------------- */
  const recorder = useRecorder({
    onError: (name) => {
      pipeline.getState().cancel();
      reportError(toSpeechError(name));
    },
    onRecorded: async (blob, durationMs) => {
      if (!blob || durationMs < TAP_MS) return emptyPress();
      setTranscribing(true);
      try {
        const { text } = await transcribe(blob, whisperLang(language));
        if (text) deliver(text);
        else emptyPress();
      } catch (err) {
        const message = err instanceof TranscribeError ? err.message : "Transcription failed. Try again.";
        pipeline.getState().cancel(message);
        if (err instanceof TranscribeError && err.status === 429) toast.warning(message, { id: "stt-rate" });
        else toast.error(message, { id: "stt-error" });
      } finally {
        setTranscribing(false);
      }
    },
  });

  const mode = effectiveEngine(engine, speech.supported, recorder.supported);
  const whisper = mode === "whisper";
  const listening = whisper ? recorder.recording : speech.listening;
  const stopping = whisper ? false : speech.stopping;

  // The meter opens its own stream while the user holds the button (browser engine: only after audiostart).
  const meterOn = whisper ? recorder.recording : speech.listening && speech.audioStarted && !speech.stopping;
  const level = useAudioLevel(meterOn, (name) => {
    const err = toSpeechError(name);
    if (!whisper && (err.code === "not-allowed" || err.code === "audio-capture")) {
      speech.stop();
      reportError(err);
    }
  });

  const canStart = (mode === "browser" || mode === "whisper") && !busy && !transcribing;
  const press = useCallback(() => {
    if (!canStart || listening) return;
    pressedAt.current = Date.now();
    pipeline.getState().begin(whisper ? "whisper" : "browser", "listening");
    if (whisper) void recorder.start();
    else speech.start();
  }, [canStart, listening, pipeline, whisper, recorder, speech]);

  const release = useCallback(() => {
    const active = whisper ? recorder.recording : speech.listening && !speech.stopping;
    if (!active) return;
    pipeline.getState().mark("transcribing");
    if (whisper) recorder.stop();
    else speech.stop();
  }, [whisper, recorder, speech, pipeline]);

  // Hold Space to talk, unless the focused element needs Space itself (text field, drag handle, checkbox…).
  // Subscribed once; the latest press/release are read through a ref so a re-render mid-hold can't lose the keyup.
  const actions = useRef({ press, release });
  useEffect(() => {
    actions.current = { press, release };
  });
  // Other UI ("Speak to edit") can start/stop this mic through the voice bus; report whether we are listening.
  useEffect(() => {
    useVoiceBus.getState().setListening(listening);
  }, [listening]);
  useEffect(
    () =>
      useVoiceBus.subscribe((state, prev) => {
        if (!state.request || state.request === prev.request) return;
        if (state.request.action === "start") actions.current.press();
        else actions.current.release();
      }),
    [],
  );
  useEffect(() => {
    let holding = false;
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey || spaceIsTaken(document.activeElement)) return;
      e.preventDefault(); // no page scroll, no "click" on a focused button
      if (e.repeat || holding) return;
      holding = true;
      actions.current.press();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !holding) return;
      e.preventDefault();
      holding = false;
      actions.current.release();
    };
    const blur = () => {
      if (!holding) return;
      holding = false;
      actions.current.release();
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

  if (mode === null) return variant === "fab" ? null : <UnsupportedNotice />;

  const pointerHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      press();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  if (variant === "fab") {
    const bubble = listening
      ? whisper
        ? t("recording")
        : [speech.finalText, speech.interimText].filter(Boolean).join(" ") || t("listening")
      : transcribing
        ? t("transcribing")
        : busy
          ? t("hintBusy")
          : null;
    return (
      <div className="pointer-events-none fixed end-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-2" data-testid="voice-panel" data-engine={mode}>
        <AnimatePresence>
          {bubble && (
            <motion.p
              key="bubble"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="max-w-[70vw] rounded-2xl border bg-popover px-3.5 py-2 text-[13px] text-popover-foreground shadow-lg"
              data-testid="voice-transcript"
              aria-live="polite"
            >
              {bubble}
            </motion.p>
          )}
        </AnimatePresence>
        <div className="pointer-events-auto relative">
          {listening && !reduceMotion && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full bg-brand/40"
              initial={{ scale: 1, opacity: 0.6 }}
              animate={{ scale: 1.6, opacity: 0 }}
              transition={{ duration: 1.3, repeat: Infinity, ease: "easeOut" }}
            />
          )}
          {listening && <LevelRing level={level} />}
          <button
            type="button"
            aria-label={listening ? t("releaseToSend") : t("holdToTalk")}
            aria-pressed={listening}
            disabled={!canStart}
            {...pointerHandlers}
            className={cn(
              "relative grid size-16 touch-none place-items-center rounded-full bg-brand-fill text-brand-foreground shadow-[0_12px_32px_-8px] shadow-brand/70 transition-transform select-none focus-visible:ring-3 focus-visible:ring-brand/40 focus-visible:outline-none disabled:opacity-60",
              listening && "scale-110",
            )}
          >
            {transcribing ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <Mic className="size-7" aria-hidden />}
          </button>
        </div>
      </div>
    );
  }

  const hint = transcribing
    ? t("hintTranscribing")
    : stopping
      ? t("hintFinishing")
      : listening
        ? t("hintListening")
        : busy
          ? t("hintBusy")
          : t("hintIdle");

  return (
    <div className="shrink-0 border-t px-3 pt-3 pb-4" data-testid="voice-panel" data-engine={mode}>
      {engine === "browser" && mode === "whisper" && (
        <p className="mb-2 text-[11px] text-muted-foreground" data-testid="voice-fallback">
          {t("whisperFallback")}
        </p>
      )}
      {/* Live transcript */}
      <div className="mb-3 min-h-[44px] rounded-lg border border-dashed bg-background/40 px-3 py-2 text-[13px] leading-snug" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {listening ? (
            <motion.p key="live" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-testid="voice-transcript">
              {whisper ? (
                <span className="text-muted-foreground/70">{t("recording")}</span>
              ) : (
                <>
                  {speech.finalText && <span className="text-foreground">{speech.finalText} </span>}
                  {speech.interimText && <span className="text-muted-foreground/70 italic">{speech.interimText}</span>}
                  {!speech.finalText && !speech.interimText && <span className="text-muted-foreground/60">{t("listening")}</span>}
                </>
              )}
            </motion.p>
          ) : transcribing ? (
            <motion.p key="stt" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Loader2 className="size-3 animate-spin" aria-hidden /> {t("transcribing")}
            </motion.p>
          ) : lastHeard ? (
            <motion.p key="heard" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} dir="auto" className="text-foreground" data-testid="voice-heard">
              {lastHeard}
            </motion.p>
          ) : (
            <motion.p key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-muted-foreground/60">
              {t("saySomething")}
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
            aria-label={listening ? t("releaseToSend") : t("holdToTalk")}
            aria-pressed={listening}
            disabled={!canStart}
            {...pointerHandlers}
            className={cn(
              "relative grid size-16 touch-none place-items-center rounded-full border transition-[background-color,box-shadow,transform] duration-150 select-none focus-visible:ring-3 focus-visible:ring-brand/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              listening
                ? "scale-105 border-brand bg-brand-fill text-brand-foreground shadow-[0_0_32px_-4px] shadow-brand/70"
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
          <span className="font-medium text-foreground">Voice isn’t available in this browser.</span> It can’t record audio
          or recognise speech. Open BolSite in a recent Chrome, Edge, Safari or Firefox, or type commands above.
        </p>
      </div>
    </div>
  );
}
