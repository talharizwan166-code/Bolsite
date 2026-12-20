/**
 * Pure audio helpers shared by the recorder (client) and /api/transcribe (server). No DOM globals.
 */

export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
/** Recording stops by itself after this long (Whisper mode). */
export const MAX_RECORDING_MS = 30_000;
/** Whisper language codes we allow; anything else → let Whisper detect. */
export const WHISPER_LANGUAGES = ["en", "ur"] as const;

/** Preferred MediaRecorder formats, best first. Safari only does mp4. */
export const RECORDER_MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"] as const;

/** Pick the first format the browser can record, or "" to let MediaRecorder choose. */
export function pickRecorderMimeType(isSupported: (type: string) => boolean): string {
  return RECORDER_MIME_TYPES.find((t) => isSupported(t)) ?? "";
}

const baseType = (mime: string) => mime.split(";")[0].trim().toLowerCase();

/** The file extension the transcription API expects for a MIME type (it sniffs the format from the name). */
export function audioExtension(mime: string): string {
  switch (baseType(mime)) {
    case "audio/ogg":
      return "ogg";
    case "audio/mp4":
    case "audio/x-m4a":
    case "audio/m4a":
    case "video/mp4":
      return "m4a";
    case "audio/wav":
    case "audio/x-wav":
    case "audio/wave":
      return "wav";
    case "audio/mpeg":
    case "audio/mp3":
      return "mp3";
    case "audio/flac":
      return "flac";
    default:
      return "webm";
  }
}

/** Audio uploads we accept. Chrome sometimes labels audio-only webm as video/webm. */
export function isAcceptedAudioType(mime: string): boolean {
  const t = baseType(mime);
  return t.startsWith("audio/") || t === "video/webm" || t === "video/mp4";
}

/* ------------------------------------------------------------------ */
/* Voice settings                                                      */
/* ------------------------------------------------------------------ */

export type VoiceEngine = "browser" | "whisper";
export type VoiceLanguage = "en" | "ur" | "auto";

/** BCP-47 tag for the browser engine. The Web Speech API cannot auto-detect, so "auto" listens for English. */
export function browserLang(lang: VoiceLanguage): string {
  return lang === "ur" ? "ur-PK" : "en-US";
}

/**
 * The engine we can actually use: the preferred one, else the other one, else null (no voice at all).
 * "unknown" while support is not known yet (server render / hydration).
 */
export function effectiveEngine(
  preferred: VoiceEngine,
  speech: boolean | null,
  recorder: boolean | null,
): VoiceEngine | null | "unknown" {
  if (speech === null || recorder === null) return "unknown";
  if (preferred === "whisper") return recorder ? "whisper" : speech ? "browser" : null;
  return speech ? "browser" : recorder ? "whisper" : null;
}

/** Whisper `language` param; undefined = auto-detect. */
export function whisperLang(lang: VoiceLanguage): string | undefined {
  return lang === "auto" ? undefined : lang;
}
