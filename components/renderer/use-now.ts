"use client";

import { useSyncExternalStore } from "react";

/**
 * The current time, rounded down to the minute, for client islands (booking slots).
 * 0 during server rendering and hydration, so markup never depends on the clock; then ticks every minute.
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 30_000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;

export function useNow(): number {
  return useSyncExternalStore(subscribe, minuteNow, () => 0);
}
