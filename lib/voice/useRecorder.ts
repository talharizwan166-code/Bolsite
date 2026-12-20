"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MAX_RECORDING_MS, pickRecorderMimeType } from "./audio";

const noopSubscribe = () => () => {};
const isSupported = () =>
  typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

type Take = {
  stream: MediaStream | null;
  recorder: MediaRecorder | null;
  chunks: Blob[];
  startedAt: number;
  stopRequested: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  done: boolean;
};

export type RecorderOptions = {
  /** Called once per take with the recording (null if nothing usable was captured) and its length in ms. */
  onRecorded?: (blob: Blob | null, durationMs: number) => void;
  /** getUserMedia / MediaRecorder failures, as a DOMException name (e.g. "NotAllowedError"). */
  onError?: (name: string) => void;
  /** Hard cap on one take; the recording stops by itself after this. */
  maxMs?: number;
};

/**
 * Push-to-talk MediaRecorder: start() opens the mic and records, stop() finishes the take and calls onRecorded.
 * Releasing before the permission prompt is answered cancels the take. The mic is always released after stop.
 */
export function useRecorder({ onRecorded, onError, maxMs = MAX_RECORDING_MS }: RecorderOptions = {}) {
  const supported = useSyncExternalStore(noopSubscribe, isSupported, () => null);
  const [recording, setRecording] = useState(false);
  const takeRef = useRef<Take | null>(null);
  const callbacks = useRef({ onRecorded, onError });
  useEffect(() => {
    callbacks.current = { onRecorded, onError };
  });

  const release = (take: Take) => {
    if (take.timer) clearTimeout(take.timer);
    take.stream?.getTracks().forEach((t) => t.stop());
  };

  const deliver = useCallback((take: Take, blob: Blob | null) => {
    if (take.done) return;
    take.done = true;
    release(take);
    if (takeRef.current === take) takeRef.current = null;
    setRecording(false);
    callbacks.current.onRecorded?.(blob, Math.round(performance.now() - take.startedAt));
  }, []);

  const stop = useCallback(() => {
    const take = takeRef.current;
    if (!take || take.stopRequested) return;
    take.stopRequested = true;
    const rec = take.recorder;
    if (!rec) return; // still waiting for permission: start() sees stopRequested and cancels
    if (rec.state === "inactive") deliver(take, null);
    else rec.stop(); // → onstop delivers the blob
  }, [deliver]);

  const start = useCallback(async () => {
    if (!isSupported() || takeRef.current) return;
    const take: Take = { stream: null, recorder: null, chunks: [], startedAt: performance.now(), stopRequested: false, timer: null, done: false };
    takeRef.current = take;
    setRecording(true);
    try {
      take.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (take.stopRequested || take.done) return deliver(take, null);
      const mimeType = pickRecorderMimeType((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(take.stream, mimeType ? { mimeType } : undefined);
      take.recorder = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) take.chunks.push(e.data);
      };
      rec.onstop = () => {
        const type = rec.mimeType || mimeType || "audio/webm";
        deliver(take, take.chunks.length ? new Blob(take.chunks, { type }) : null);
      };
      rec.onerror = () => {
        callbacks.current.onError?.("unknown");
        deliver(take, null);
      };
      take.startedAt = performance.now();
      rec.start(250);
      take.timer = setTimeout(stop, maxMs);
    } catch (e) {
      callbacks.current.onError?.(e instanceof DOMException ? e.name : "unknown");
      take.done = true;
      release(take);
      if (takeRef.current === take) takeRef.current = null;
      setRecording(false);
    }
  }, [deliver, maxMs, stop]);

  // Never keep the mic open after unmount.
  useEffect(
    () => () => {
      const take = takeRef.current;
      takeRef.current = null;
      if (!take) return;
      take.done = true;
      if (take.recorder && take.recorder.state !== "inactive") take.recorder.stop();
      release(take);
    },
    [],
  );

  return { supported, recording, start, stop };
}
