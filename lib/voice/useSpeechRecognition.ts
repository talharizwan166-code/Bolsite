"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readResults, toSpeechError, utteranceText, type ResultListLike, type SpeechError } from "./speech-utils";

/** The slice of the (still non-standard, not in lib.dom) SpeechRecognition interface we use. */
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onsoundend: (() => void) | null;
  onaudioend: (() => void) | null;
  onnomatch: (() => void) | null;
  onresult: ((e: { results: ResultListLike }) => void) | null;
  onerror: ((e: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noopSubscribe = () => () => {};

/** After stop(), how long we wait for the browser's last result + end before using what we have. */
export const STOP_GRACE_MS = 1500;
/** If the browser ends the session by itself while the button is still held, reopen it this many times. */
const MAX_RESTARTS = 3;

const DEV = process.env.NODE_ENV !== "production";
function devLog(t0: number, event: string, detail?: unknown) {
  if (!DEV) return;
  const tag = `[voice +${Math.round(performance.now() - t0)}ms] ${event}`;
  if (detail === undefined) console.info(tag);
  else console.info(tag, detail);
}

const join = (...parts: string[]) => utteranceText(parts.filter(Boolean).join(" "), "");

/** One press of the button. It can span several recognizers if the browser ends one early. */
type Session = {
  t0: number;
  rec: Recognition | null;
  /** Text from recognizers that already ended during this press. */
  carried: string;
  final: string;
  interim: string;
  failed: boolean;
  noSpeech: boolean;
  stopRequested: boolean;
  restarts: number;
  timer: ReturnType<typeof setTimeout> | null;
  done: boolean;
};

export type SpeechRecognitionOptions = {
  /** BCP-47 language, e.g. "en-US", "ur-PK". */
  lang?: string;
  /** Called once per press when recognition is over, with the full utterance ("" if nothing was heard). */
  onEnd?: (text: string) => void;
  /** Called for real failures (not for a normal stop). An empty "no-speech" press comes here, not to onEnd. */
  onError?: (error: SpeechError) => void;
};

export type SpeechRecognitionState = {
  /** null during SSR/hydration (unknown), then true/false in the browser. */
  supported: boolean | null;
  /** True from start() until the utterance is delivered (including the grace period after stop()). */
  listening: boolean;
  /** True once the browser reports it is capturing audio (safe moment to open the level meter). */
  audioStarted: boolean;
  /** True between stop() and the final result/end. */
  stopping: boolean;
  interimText: string;
  finalText: string;
  start: () => void;
  stop: () => void;
  error: SpeechError | null;
};

/**
 * Push-to-talk wrapper around SpeechRecognition / webkitSpeechRecognition.
 * start() begins a session (continuous, interim results). stop() asks the browser to finalise; we then wait for
 * the last onresult/onend for up to STOP_GRACE_MS before deciding what was said. In development every recognition
 * event is logged to the console as `[voice +Nms] event`.
 */
export function useSpeechRecognition({ lang = "en-US", onEnd, onError }: SpeechRecognitionOptions = {}): SpeechRecognitionState {
  const supported = useSyncExternalStore(noopSubscribe, () => getRecognitionCtor() !== null, () => null);
  const [listening, setListening] = useState(false);
  const [audioStarted, setAudioStarted] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [finalText, setFinalText] = useState("");
  const [error, setError] = useState<SpeechError | null>(null);

  const sessionRef = useRef<Session | null>(null);
  const callbacks = useRef({ onEnd, onError });
  useEffect(() => {
    callbacks.current = { onEnd, onError };
  });

  const fail = useCallback((err: SpeechError) => {
    setError(err);
    callbacks.current.onError?.(err);
  }, []);

  /** Deliver the utterance exactly once and reset the UI. */
  const finish = useCallback(
    (s: Session, reason: string) => {
      if (s.done) return;
      s.done = true;
      if (s.timer) clearTimeout(s.timer);
      if (sessionRef.current === s) sessionRef.current = null;
      const text = join(s.carried, utteranceText(s.final, s.interim));
      devLog(s.t0, `finish (${reason})`, { text, failed: s.failed, noSpeech: s.noSpeech, restarts: s.restarts });
      setListening(false);
      setAudioStarted(false);
      setStopping(false);
      setFinalText(text);
      setInterimText("");
      if (s.failed) return;
      if (!text && s.noSpeech) return fail(toSpeechError("no-speech"));
      callbacks.current.onEnd?.(text);
    },
    [fail],
  );

  /** Create and start one recognizer for the session (again after an early end). */
  const open = useCallback(
    function openRecognizer(s: Session, Ctor: RecognitionCtor) {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true; // keep listening through pauses while the button is held
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      s.rec = rec;
      s.final = "";
      s.interim = "";

      const live = () => sessionRef.current === s && s.rec === rec && !s.done;
      const log = (name: string) => () => devLog(s.t0, name);

      rec.onstart = log("start");
      rec.onaudiostart = () => {
        devLog(s.t0, "audiostart");
        if (live()) setAudioStarted(true);
      };
      rec.onsoundstart = log("soundstart");
      rec.onspeechstart = log("speechstart");
      rec.onspeechend = log("speechend");
      rec.onsoundend = log("soundend");
      rec.onaudioend = log("audioend");
      rec.onnomatch = log("nomatch");

      rec.onresult = (e) => {
        const r = readResults(e.results);
        devLog(s.t0, live() ? "result" : "result (ignored, session over)", r);
        if (!live()) return;
        s.final = r.final;
        s.interim = r.interim;
        setFinalText(join(s.carried, s.final));
        setInterimText(s.interim);
      };
      rec.onerror = (e) => {
        devLog(s.t0, "error", e.message ? `${e.error}: ${e.message}` : e.error);
        if (!live()) return;
        const err = toSpeechError(e.error);
        if (err.code === "aborted") return; // our own abort() or a page change; onend decides
        if (err.code === "no-speech") {
          s.noSpeech = true; // soft: only reported if the whole press ends up empty
          return;
        }
        s.failed = true;
        fail(err);
      };
      rec.onend = () => {
        devLog(s.t0, "end");
        if (!live()) return;
        s.carried = join(s.carried, utteranceText(s.final, s.interim));
        s.final = "";
        s.interim = "";
        // The browser ended on its own while the user is still holding: reopen instead of giving up.
        if (!s.stopRequested && !s.failed && s.restarts < MAX_RESTARTS) {
          s.restarts++;
          devLog(s.t0, `ended early, restarting (${s.restarts}/${MAX_RESTARTS})`);
          openRecognizer(s, Ctor);
          return;
        }
        finish(s, "end");
      };

      try {
        rec.start();
      } catch (e) {
        devLog(s.t0, "start() threw", e);
        s.failed = true;
        fail(toSpeechError("unknown"));
        finish(s, "start failed");
      }
    },
    [lang, fail, finish],
  );

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor || sessionRef.current) return;
    const s: Session = {
      t0: performance.now(),
      rec: null,
      carried: "",
      final: "",
      interim: "",
      failed: false,
      noSpeech: false,
      stopRequested: false,
      restarts: 0,
      timer: null,
      done: false,
    };
    sessionRef.current = s;
    devLog(s.t0, "start() called", { lang });
    setError(null);
    setFinalText("");
    setInterimText("");
    setAudioStarted(false);
    setStopping(false);
    setListening(true);
    open(s, Ctor);
  }, [lang, open]);

  const stop = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.stopRequested || s.done) return;
    s.stopRequested = true;
    setStopping(true);
    devLog(s.t0, "stop() called, waiting for final result/end");
    s.timer = setTimeout(() => {
      devLog(s.t0, `no end within ${STOP_GRACE_MS}ms, using what we have`);
      const rec = s.rec;
      finish(s, "timeout");
      rec?.abort();
    }, STOP_GRACE_MS);
    try {
      s.rec?.stop();
    } catch (e) {
      devLog(s.t0, "stop() threw", e);
    }
  }, [finish]);

  // Never leave the microphone open after unmount.
  useEffect(
    () => () => {
      const s = sessionRef.current;
      sessionRef.current = null;
      if (!s) return;
      s.done = true;
      if (s.timer) clearTimeout(s.timer);
      s.rec?.abort();
    },
    [],
  );

  return { supported, listening, audioStarted, stopping, interimText, finalText, start, stop, error };
}
