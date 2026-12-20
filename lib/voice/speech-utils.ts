/**
 * Pure helpers for the Web Speech API (no React, no DOM globals), so they can be unit-tested.
 */

/** The parts of SpeechRecognitionResultList we read. */
export type ResultListLike = ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>>;

/** Split a recognition result list into the settled (final) text and the still-changing (interim) text. */
export function readResults(results: ResultListLike): { final: string; interim: string } {
  const final: string[] = [];
  const interim: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const text = result[0]?.transcript.trim();
    if (!text) continue;
    (result.isFinal ? final : interim).push(text);
  }
  return { final: final.join(" "), interim: interim.join(" ") };
}

/**
 * The text to send when the user lets go. Chrome usually finalises the last phrase on stop(),
 * but if it ends with only interim words left we use those instead of dropping them.
 */
export function utteranceText(final: string, interim: string): string {
  return [final, interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

export type SpeechErrorCode =
  | "not-allowed"
  | "no-speech"
  | "audio-capture"
  | "network"
  | "language-not-supported"
  | "aborted"
  | "unknown";

export type SpeechError = { code: SpeechErrorCode; message: string };

const MESSAGES: Record<SpeechErrorCode, string> = {
  "not-allowed":
    "Microphone access is blocked. Click the lock icon in the address bar, allow the microphone, then try again.",
  "no-speech": "I didn't hear anything. Hold the button and speak a little closer to the mic.",
  "audio-capture": "No microphone found. Plug one in or check your system sound settings.",
  network: "The speech service could not be reached. Check your connection, or type the command instead.",
  "language-not-supported": "This browser can't recognise that language yet. Try English, or type the command.",
  aborted: "Listening was cancelled.",
  unknown: "Voice input stopped unexpectedly. Please try again.",
};

/** Map a SpeechRecognition error string (or a getUserMedia DOMException name) to a friendly error. */
export function toSpeechError(raw: string): SpeechError {
  const code: SpeechErrorCode = (() => {
    switch (raw) {
      case "not-allowed":
      case "service-not-allowed":
      case "NotAllowedError":
      case "SecurityError":
        return "not-allowed";
      case "no-speech":
        return "no-speech";
      case "audio-capture":
      case "NotFoundError":
      case "NotReadableError":
        return "audio-capture";
      case "network":
        return "network";
      case "language-not-supported":
        return "language-not-supported";
      case "aborted":
      case "AbortError":
        return "aborted";
      default:
        return "unknown";
    }
  })();
  return { code, message: MESSAGES[code] };
}

/** Roles whose widgets use Space themselves (toggle, pick up, choose). */
const SPACE_ROLES = new Set(["checkbox", "switch", "slider", "option", "menuitem", "menuitemcheckbox", "menuitemradio", "spinbutton"]);

/**
 * True when Space belongs to the focused element, so hold-Space-to-talk must not take it: text fields
 * (Space types a space), drag handles (dnd-kit sets aria-roledescription, Space picks up / drops) and
 * toggle-like widgets.
 */
export function spaceIsTaken(el: Element | null): boolean {
  if (!el) return false;
  if (isTextInput(el)) return true;
  if (el.hasAttribute("aria-roledescription")) return true;
  const role = el.getAttribute("role");
  return role !== null && SPACE_ROLES.has(role);
}

/** True when the focused element takes text input, so Space must type a space rather than start listening. */
export function isTextInput(el: Element | null): boolean {
  if (!el) return false;
  if ((el as HTMLElement).isContentEditable) return true;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName !== "INPUT") return false;
  const type = (el as HTMLInputElement).type;
  return !["button", "checkbox", "radio", "range", "submit", "reset", "color", "file", "image"].includes(type);
}
