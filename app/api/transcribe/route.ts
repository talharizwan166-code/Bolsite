import { AIError, RateLimitError, transcribeAudio } from "@/lib/ai";
import { audioExtension, isAcceptedAudioType, MAX_AUDIO_BYTES, WHISPER_LANGUAGES } from "@/lib/voice/audio";
import { clientIp, hashIp } from "@/lib/server/ip";
import { createLimiter, tooManyRequests } from "@/lib/server/rate-limit";

/** Public (the editor works without an account): per-IP limit so one client cannot use up the Whisper quota. */
const perMinute = createLimiter({ limit: 20, windowMs: 60_000 });

/**
 * POST /api/transcribe (multipart/form-data)
 *   audio:    the recorded clip (webm/ogg/mp4/wav…), max 10 MB
 *   language: optional "en" | "ur"; omitted = Whisper auto-detects
 * → { text, language, durationSec, ms } | { error }
 */

const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  Response.json({ error, ...extra }, { status });

export async function POST(request: Request) {
  if (!perMinute(hashIp(clientIp(request.headers), "transcribe"))) return tooManyRequests("Too many recordings in a minute. Wait a moment and try again.", 60);
  // Cheap early reject before buffering a huge body.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_AUDIO_BYTES + 64_000) return fail(413, "Recording is too large (max 10 MB).");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "Send the audio as multipart/form-data with an \"audio\" field.");
  }

  const audio = form.get("audio");
  if (!(audio instanceof Blob)) return fail(400, "Missing \"audio\" file.");
  if (audio.size === 0) return fail(400, "The recording is empty.");
  if (audio.size > MAX_AUDIO_BYTES) return fail(413, "Recording is too large (max 10 MB).");
  if (!isAcceptedAudioType(audio.type)) return fail(415, `Unsupported audio type "${audio.type || "unknown"}".`);

  const rawLang = form.get("language");
  const language = typeof rawLang === "string" && rawLang !== "" && rawLang !== "auto" ? rawLang : undefined;
  if (language && !(WHISPER_LANGUAGES as readonly string[]).includes(language)) {
    return fail(400, `Unsupported language "${language}". Use ${WHISPER_LANGUAGES.join(", ")} or leave it out.`);
  }

  const started = Date.now();
  try {
    const result = await transcribeAudio({ audio, filename: `speech.${audioExtension(audio.type)}`, language });
    return Response.json({ text: result.text, language: result.language, durationSec: result.durationSec, ms: Date.now() - started });
  } catch (err) {
    if (err instanceof RateLimitError) {
      return Response.json(
        { error: err.message, code: "rate_limited", retryAfter: err.retryAfterSeconds },
        { status: 429, headers: err.retryAfterSeconds ? { "Retry-After": String(Math.ceil(err.retryAfterSeconds)) } : {} },
      );
    }
    if (err instanceof AIError) {
      console.error("[transcribe] AI error:", err.message);
      return fail(err.status, err.publicMessage);
    }
    console.error("[transcribe] unexpected:", err);
    return fail(500, "Something went wrong while transcribing. Try again.");
  }
}
