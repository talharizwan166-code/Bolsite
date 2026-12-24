import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiModelName, AIConfigError, AIError, callAgent, RateLimitError, transcribeAudio } from "@/lib/ai";

/** The provider file against a fake fetch: request shape, parsing, and every error the editor can show. */

const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const ask = () => callAgent({ system: "sys", messages: [{ role: "user", content: "hi" }], tools: [] });
const listen = (language?: string) => transcribeAudio({ audio: new Blob(["x"]), filename: "speech.webm", language });

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GROQ_API_KEY", "test-key");
  vi.stubEnv("GROQ_MODEL", "");
  vi.stubEnv("GROQ_WHISPER_MODEL", "");
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("callAgent", () => {
  it("sends the prompt and tools, and parses tool calls (bad JSON → undefined args)", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        model: "m",
        choices: [{ message: { content: " hello ", tool_calls: [
          { id: "1", type: "function", function: { name: "set_theme", arguments: '{"primary":"#111111"}' } },
          { id: "2", type: "function", function: { name: "undo", arguments: "" } },
          { id: "3", type: "function", function: { name: "undo", arguments: "{oops" } },
        ] } }],
        usage: { prompt_tokens: 10, completion_tokens: 2 },
      }),
    );
    const res = await ask();
    expect(res.toolCalls.map((c) => c.args)).toEqual([{ primary: "#111111" }, {}, undefined]);
    expect(res).toMatchObject({ text: "hello", model: "m", usage: { promptTokens: 10, completionTokens: 2 } });
    const init = fetchMock.mock.calls[0][1]!;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    expect(JSON.parse(String(init.body))).toMatchObject({ tool_choice: "required", messages: [{ role: "system", content: "sys" }, { role: "user", content: "hi" }] });
  });

  it("uses GROQ_MODEL when set, and reports no usage when the provider sends none", async () => {
    vi.stubEnv("GROQ_MODEL", "other/model");
    expect(aiModelName()).toBe("other/model");
    fetchMock.mockResolvedValueOnce(json({ choices: [{ message: {} }] }));
    expect(await ask()).toMatchObject({ toolCalls: [], text: null, model: "other/model", usage: undefined });
  });

  it("429: reads Retry-After as seconds, as a date, or not at all", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 429, { "retry-after": "7" }));
    await expect(ask()).rejects.toMatchObject({ name: "RateLimitError", status: 429, retryAfterSeconds: 7 });
    fetchMock.mockResolvedValueOnce(json({}, 429, { "retry-after": "Thu, 01 Jan 1970 00:00:00 GMT" }));
    await expect(ask()).rejects.toMatchObject({ retryAfterSeconds: 0 });
    fetchMock.mockResolvedValueOnce(json({}, 429));
    await expect(ask()).rejects.toBeInstanceOf(RateLimitError);
  });

  it("maps provider errors to messages a user can act on", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: "tool_use_failed" } }, 400));
    await expect(ask()).rejects.toThrow(/malformed edit/);
    fetchMock.mockResolvedValueOnce(json({ error: { message: "boom" } }, 500));
    await expect(ask()).rejects.toThrow("AI request failed (500): boom");
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 503 }));
    await expect(ask()).rejects.toThrow("AI request failed (503)");
    fetchMock.mockResolvedValueOnce(json({ choices: [] }));
    await expect(ask()).rejects.toThrow(/empty response/);
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await expect(ask()).rejects.toMatchObject({ status: 504, message: "Could not reach the AI service." });
    fetchMock.mockRejectedValueOnce(new DOMException("t", "TimeoutError"));
    await expect(ask()).rejects.toThrow(/took too long/);
  });

  it("missing or rejected key: the browser never sees setup details in production", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 401));
    await expect(ask()).rejects.toBeInstanceOf(AIConfigError);
    vi.stubEnv("GROQ_API_KEY", "");
    const err = (await ask().catch((e: unknown) => e)) as AIConfigError;
    expect(err.publicMessage).toContain("GROQ_API_KEY");
    vi.stubEnv("NODE_ENV", "production");
    expect(err.publicMessage).not.toContain("GROQ");
    expect(new AIError("plain").publicMessage).toBe("plain");
  });

  it("logs the remaining budget in development only", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "development");
    fetchMock.mockResolvedValueOnce(json({ choices: [{ message: {} }] }, 200, { "x-ratelimit-limit-tokens": "8000" }));
    await ask();
    expect(info).toHaveBeenCalledWith(expect.stringContaining("/8000"));
    fetchMock.mockResolvedValueOnce(json({ choices: [{ message: {} }] }));
    await ask();
    expect(info).toHaveBeenCalledTimes(1);
    info.mockRestore();
  });
});

describe("transcribeAudio", () => {
  it("uploads the clip and returns text, language and duration", async () => {
    fetchMock.mockResolvedValueOnce(json({ text: " logo bara karo ", language: "urdu", duration: 1.5 }));
    expect(await listen("ur")).toEqual({ text: "logo bara karo", language: "urdu", durationSec: 1.5, model: "whisper-large-v3-turbo" });
    const form = fetchMock.mock.calls[0][1]!.body as FormData;
    expect(form.get("language")).toBe("ur");
    expect((form.get("file") as File).name).toBe("speech.webm");
    fetchMock.mockResolvedValueOnce(json({}));
    expect(await listen()).toMatchObject({ text: "", language: null, durationSec: null });
    expect((fetchMock.mock.calls[1][1]!.body as FormData).has("language")).toBe(false);
  });

  it("reports the same kinds of errors as the agent call", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 429, { "retry-after": "3" }));
    await expect(listen()).rejects.toMatchObject({ retryAfterSeconds: 3 });
    fetchMock.mockResolvedValueOnce(json({}, 401));
    await expect(listen()).rejects.toBeInstanceOf(AIConfigError);
    fetchMock.mockResolvedValueOnce(json({ error: { message: "bad audio" } }, 400));
    await expect(listen()).rejects.toThrow("Transcription failed (400): bad audio");
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await expect(listen()).rejects.toThrow(/Could not reach the speech/);
    fetchMock.mockRejectedValueOnce(new DOMException("t", "TimeoutError"));
    await expect(listen()).rejects.toThrow(/too long/);
    vi.stubEnv("GROQ_API_KEY", "");
    await expect(listen()).rejects.toBeInstanceOf(AIConfigError);
  });
});
