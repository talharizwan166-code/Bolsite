/**
 * The ONLY file that talks to an LLM. Swap providers (Groq now, Claude API later) by changing this file.
 *
 * Server-side only: it reads GROQ_API_KEY from the environment. Never import it from a client component.
 */

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const TIMEOUT_MS = 30_000;

if (typeof window !== "undefined") {
  throw new Error("lib/ai.ts is server-only and must never be bundled into client code");
}

/* ------------------------------------------------------------------ */
/* Types (OpenAI-compatible)                                           */
/* ------------------------------------------------------------------ */

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: RawToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolDefinition = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

type RawToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

/** A tool call from the model. `args` is the parsed JSON, or `undefined` if the model sent invalid JSON. */
export type ToolCall = { id: string; name: string; args: unknown; rawArgs: string };

export type AgentResult = {
  toolCalls: ToolCall[];
  /** Any plain text the model also produced (never used as site content). */
  text: string | null;
  model: string;
  usage?: { promptTokens: number; completionTokens: number };
  /** The assistant message as sent, for multi-turn follow-ups (e.g. a repair round). */
  assistantMessage: ChatMessage;
};

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

export class AIError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
    this.name = "AIError";
  }
  /** What the browser may see. Configuration details (variable names, setup hints) stay in the server log in production. */
  get publicMessage(): string {
    return this.message;
  }
}

/** The provider is rate limiting us (HTTP 429). `retryAfterSeconds` comes from the Retry-After header when present. */
export class RateLimitError extends AIError {
  constructor(public readonly retryAfterSeconds: number | null) {
    super(
      retryAfterSeconds
        ? `The AI is busy (rate limit). Try again in ${Math.ceil(retryAfterSeconds)} s.`
        : "The AI is busy (rate limit). Wait a few seconds and try again.",
      429,
    );
    this.name = "RateLimitError";
  }
}

/** Missing or invalid configuration (e.g. no API key). */
export class AIConfigError extends AIError {
  constructor(message: string) {
    super(message, 500);
    this.name = "AIConfigError";
  }
  override get publicMessage(): string {
    return process.env.NODE_ENV === "production" ? "The AI service is not set up on this server yet." : this.message;
  }
}

/* ------------------------------------------------------------------ */
/* Call                                                                */
/* ------------------------------------------------------------------ */

export function aiModelName() {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
}

function parseRetryAfter(res: Response): number | null {
  const header = res.headers.get("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return seconds;
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, (date - Date.now()) / 1000);
}

/** Dev only: print the provider's remaining request/token budget (response headers, never the key). */
function logRateLimits(res: Response) {
  if (process.env.NODE_ENV !== "development") return;
  const h = (name: string) => res.headers.get(`x-ratelimit-${name}`);
  if (!h("limit-tokens") && !h("limit-requests")) return;
  console.info(
    `[ai] ${res.status} · tokens/min ${h("remaining-tokens")}/${h("limit-tokens")} (reset ${h("reset-tokens")}) · requests/day ${h("remaining-requests")}/${h("limit-requests")}`,
  );
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Send one chat completion with tools and return the tool calls.
 * Throws RateLimitError on 429, AIConfigError when the key is missing, AIError on anything else.
 */
export async function callAgent({
  system,
  messages,
  tools,
  toolChoice = "required",
  temperature = 0.2,
}: {
  system: string;
  messages: ChatMessage[];
  tools: ToolDefinition[];
  toolChoice?: "required" | "auto" | "none";
  temperature?: number;
}): Promise<AgentResult> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new AIConfigError("GROQ_API_KEY is not set. Add it to .env.local and restart the dev server.");

  const model = aiModelName();
  let res: Response;
  try {
    res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, ...messages],
        tools,
        tool_choice: toolChoice,
        parallel_tool_calls: true,
        temperature,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    throw new AIError(timedOut ? "The AI took too long to answer. Try again." : "Could not reach the AI service.", 504);
  }

  logRateLimits(res);
  if (res.status === 429) throw new RateLimitError(parseRetryAfter(res));

  const body = (await res.json().catch(() => null)) as GroqResponse | GroqErrorBody | null;

  if (!res.ok) {
    const err = (body as GroqErrorBody | null)?.error;
    if (res.status === 401) throw new AIConfigError("GROQ_API_KEY was rejected (401). Check the key in .env.local.");
    if (err?.code === "tool_use_failed") {
      throw new AIError("The AI produced a malformed edit. Try rephrasing the command.", 502);
    }
    throw new AIError(`AI request failed (${res.status})${err?.message ? `: ${err.message}` : ""}`, 502);
  }

  const message = (body as GroqResponse | null)?.choices?.[0]?.message;
  if (!message) throw new AIError("The AI returned an empty response.");

  const rawCalls = message.tool_calls ?? [];
  return {
    toolCalls: rawCalls.map((c) => ({
      id: c.id,
      name: c.function.name,
      args: safeJson(c.function.arguments || "{}"),
      rawArgs: c.function.arguments,
    })),
    text: message.content?.trim() || null,
    model: (body as GroqResponse).model ?? model,
    usage: (body as GroqResponse).usage
      ? {
          promptTokens: (body as GroqResponse).usage!.prompt_tokens,
          completionTokens: (body as GroqResponse).usage!.completion_tokens,
        }
      : undefined,
    assistantMessage: { role: "assistant", content: message.content ?? null, tool_calls: rawCalls },
  };
}

/* ------------------------------------------------------------------ */
/* Speech to text (Whisper)                                            */
/* ------------------------------------------------------------------ */

const WHISPER_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const DEFAULT_WHISPER_MODEL = "whisper-large-v3-turbo";

export type Transcription = {
  text: string;
  /** Detected (or forced) language as Whisper reports it, e.g. "english", "urdu". */
  language: string | null;
  /** Audio length in seconds, when the provider reports it. */
  durationSec: number | null;
  model: string;
};

/**
 * Transcribe one audio clip. `language` is an ISO-639-1 code ("en", "ur"); omit it to let Whisper detect.
 * The filename's extension tells the provider the container format (webm, ogg, mp4, wav…).
 */
export async function transcribeAudio({
  audio,
  filename,
  language,
}: {
  audio: Blob;
  filename: string;
  language?: string;
}): Promise<Transcription> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new AIConfigError("GROQ_API_KEY is not set. Add it to .env.local and restart the dev server.");

  const model = process.env.GROQ_WHISPER_MODEL?.trim() || DEFAULT_WHISPER_MODEL;
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", model);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  if (language) form.append("language", language);

  let res: Response;
  try {
    res = await fetch(WHISPER_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    throw new AIError(timedOut ? "Transcription took too long. Try a shorter command." : "Could not reach the speech service.", 504);
  }

  if (res.status === 429) throw new RateLimitError(parseRetryAfter(res));
  const body = (await res.json().catch(() => null)) as WhisperResponse | GroqErrorBody | null;
  if (!res.ok) {
    if (res.status === 401) throw new AIConfigError("GROQ_API_KEY was rejected (401). Check the key in .env.local.");
    const err = (body as GroqErrorBody | null)?.error;
    throw new AIError(`Transcription failed (${res.status})${err?.message ? `: ${err.message}` : ""}`, 502);
  }
  const data = body as WhisperResponse;
  return {
    text: (data.text ?? "").trim(),
    language: data.language ?? null,
    durationSec: typeof data.duration === "number" ? data.duration : null,
    model,
  };
}

type WhisperResponse = { text?: string; language?: string; duration?: number };

type GroqResponse = {
  model?: string;
  choices?: { message?: { content?: string | null; tool_calls?: RawToolCall[] } }[];
  usage?: { prompt_tokens: number; completion_tokens: number };
};

type GroqErrorBody = { error?: { message?: string; code?: string; type?: string } };
