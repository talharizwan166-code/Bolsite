"use client";

import { MAX_AUDIO_BYTES } from "./audio";

export type TranscribeResult = { text: string; language: string | null; ms: number };

export class TranscribeError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "TranscribeError";
  }
}

/** Upload a recording to /api/transcribe. Throws TranscribeError with a friendly message. */
export async function transcribe(blob: Blob, language: string | undefined): Promise<TranscribeResult> {
  if (blob.size > MAX_AUDIO_BYTES) throw new TranscribeError("That recording is too long. Keep commands under 30 seconds.", 413);
  const form = new FormData();
  form.append("audio", blob, "speech");
  if (language) form.append("language", language);

  let res: Response;
  try {
    res = await fetch("/api/transcribe", { method: "POST", body: form });
  } catch {
    throw new TranscribeError("Network error: could not reach the server.", 0);
  }
  const data = (await res.json().catch(() => null)) as (Partial<TranscribeResult> & { error?: string }) | null;
  if (!res.ok || !data || data.error) {
    throw new TranscribeError(data?.error ?? `Transcription failed (${res.status}).`, res.status);
  }
  return { text: (data.text ?? "").trim(), language: data.language ?? null, ms: data.ms ?? 0 };
}
