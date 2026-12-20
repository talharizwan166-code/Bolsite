"use client";

import { useMotionValue, type MotionValue } from "framer-motion";
import { useEffect, useRef } from "react";

/**
 * Live microphone loudness (0..1) while `active`, via getUserMedia + AnalyserNode.
 * Returns a MotionValue so the meter animates at 60 fps without re-rendering React.
 * The stream is closed as soon as `active` turns false.
 *
 * It runs alongside SpeechRecognition, which captures the same mic. To avoid disturbing it, MicButton only turns
 * this on after recognition's `audiostart`, and we ask for the raw signal (no echo cancellation / noise
 * suppression / AGC), so Chrome doesn't reconfigure the shared capture device. Debug switch (dev):
 * `localStorage.setItem("bolsite:no-meter", "1")` disables the meter entirely.
 */
export function useAudioLevel(active: boolean, onError?: (name: string) => void): MotionValue<number> {
  const level = useMotionValue(0);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    if (!active) return;
    if (!navigator.mediaDevices?.getUserMedia) return; // insecure context or very old browser: meter just stays flat
    if (localStorage.getItem("bolsite:no-meter") === "1") {
      devLog("level meter disabled (bolsite:no-meter)");
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let raf = 0;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
        if (cancelled) return;
        devLog("level meter stream opened");
        ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);

        let smooth = 0;
        const tick = () => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (const v of buf) {
            const x = (v - 128) / 128;
            sum += x * x;
          }
          const rms = Math.sqrt(sum / buf.length);
          // Speech RMS is usually 0.02–0.3; stretch it so normal talking fills most of the meter.
          const target = Math.min(1, rms * 4);
          smooth = target > smooth ? smooth * 0.4 + target * 0.6 : smooth * 0.85 + target * 0.15;
          level.set(smooth);
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        devLog("level meter getUserMedia failed", e);
        if (!cancelled) onErrorRef.current?.(e instanceof DOMException ? e.name : "unknown");
      } finally {
        if (cancelled) stream?.getTracks().forEach((t) => t.stop());
      }
    })();

    return () => {
      cancelled = true;
      if (stream) devLog("level meter stream closed");
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      level.set(0);
    };
  }, [active, level]);

  return level;
}

function devLog(msg: string, detail?: unknown) {
  if (process.env.NODE_ENV === "production") return;
  if (detail === undefined) console.info(`[voice] ${msg}`);
  else console.info(`[voice] ${msg}`, detail);
}
