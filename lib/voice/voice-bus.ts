"use client";

import { create } from "zustand";

/**
 * A tiny bridge so other UI (e.g. the section toolbar's "Speak to edit") can start or stop the one mounted
 * MicButton, and can see whether it is listening. MicButton subscribes to requests and reports its state.
 */
type VoiceBus = {
  listening: boolean;
  /** Increments on every request, so the same request twice still triggers. */
  request: { action: "start" | "stop"; n: number } | null;
  setListening: (listening: boolean) => void;
};

export const useVoiceBus = create<VoiceBus>()((set) => ({
  listening: false,
  request: null,
  setListening: (listening) => set({ listening }),
}));

export function requestVoice(action: "start" | "stop") {
  useVoiceBus.setState((s) => ({ request: { action, n: (s.request?.n ?? 0) + 1 } }));
}

export const useVoiceListening = () => useVoiceBus((s) => s.listening);
