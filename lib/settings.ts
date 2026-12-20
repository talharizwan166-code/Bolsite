"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { VoiceEngine, VoiceLanguage } from "@/lib/voice/audio";

/**
 * User preferences, persisted in localStorage ("bolsite:settings").
 * `skipHydration` keeps the server render and the first client render identical; EditorShell calls
 * `useSettings.persist.rehydrate()` after mount to load the saved values.
 */
export type Settings = {
  voiceEngine: VoiceEngine;
  voiceLanguage: VoiceLanguage;
  /** Language of the editor UI itself (not the website). */
  uiLanguage: "en" | "ur";
  setVoiceEngine: (engine: VoiceEngine) => void;
  setVoiceLanguage: (lang: VoiceLanguage) => void;
  setUiLanguage: (lang: "en" | "ur") => void;
};

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      voiceEngine: "browser",
      voiceLanguage: "en",
      uiLanguage: "en",
      setVoiceEngine: (voiceEngine) => set({ voiceEngine }),
      setVoiceLanguage: (voiceLanguage) => set({ voiceLanguage }),
      setUiLanguage: (uiLanguage) => set({ uiLanguage }),
    }),
    {
      name: "bolsite:settings",
      version: 1,
      // window.localStorage (not the bare global): Node 26 has its own experimental localStorage that warns during prerender.
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
      partialize: ({ voiceEngine, voiceLanguage, uiLanguage }) => ({ voiceEngine, voiceLanguage, uiLanguage }),
    },
  ),
);
