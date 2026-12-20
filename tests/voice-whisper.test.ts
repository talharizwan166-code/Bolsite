import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/transcribe/route";
import { RateLimitError, transcribeAudio } from "@/lib/ai";
import {
  audioExtension,
  browserLang,
  effectiveEngine,
  isAcceptedAudioType,
  MAX_AUDIO_BYTES,
  pickRecorderMimeType,
  whisperLang,
} from "@/lib/voice/audio";
import { averageLatency, runTimings, usePipeline, type PipelineRun } from "@/lib/voice/pipeline";

describe("audio helpers", () => {
  it("maps MIME types to the extension Whisper sniffs", () => {
    expect(audioExtension("audio/webm;codecs=opus")).toBe("webm");
    expect(audioExtension("audio/ogg;codecs=opus")).toBe("ogg");
    expect(audioExtension("audio/mp4")).toBe("m4a");
    expect(audioExtension("audio/wav")).toBe("wav");
    expect(audioExtension("")).toBe("webm");
  });

  it("accepts audio uploads only", () => {
    expect(isAcceptedAudioType("audio/webm")).toBe(true);
    expect(isAcceptedAudioType("video/webm")).toBe(true);
    expect(isAcceptedAudioType("image/png")).toBe(false);
    expect(isAcceptedAudioType("")).toBe(false);
  });

  it("picks the first recordable format", () => {
    expect(pickRecorderMimeType((t) => t === "audio/mp4")).toBe("audio/mp4");
    expect(pickRecorderMimeType(() => true)).toBe("audio/webm;codecs=opus");
    expect(pickRecorderMimeType(() => false)).toBe("");
  });

  it("maps the language setting per engine", () => {
    expect(browserLang("ur")).toBe("ur-PK");
    expect(browserLang("auto")).toBe("en-US");
    expect(whisperLang("auto")).toBeUndefined();
    expect(whisperLang("ur")).toBe("ur");
  });

  it("falls back to the engine the browser supports", () => {
    expect(effectiveEngine("browser", true, true)).toBe("browser");
    expect(effectiveEngine("browser", false, true)).toBe("whisper");
    expect(effectiveEngine("whisper", true, false)).toBe("browser");
    expect(effectiveEngine("whisper", false, false)).toBeNull();
    expect(effectiveEngine("browser", null, true)).toBe("unknown");
  });
});

describe("pipeline timings", () => {
  beforeEach(() => usePipeline.setState({ stage: "idle", source: null, marks: {}, runs: [], message: null }));

  it("computes stage durations from marks", () => {
    expect(runTimings({ listening: 0, transcribing: 1200, thinking: 1700, done: 2900 })).toEqual({
      listenMs: 1200,
      transcribeMs: 500,
      agentMs: 1200,
    });
    expect(runTimings({ thinking: 10, done: 50 })).toEqual({ listenMs: null, transcribeMs: null, agentMs: 40 });
  });

  it("records a run through all stages", () => {
    const p = usePipeline.getState();
    p.begin("whisper", "listening");
    p.mark("transcribing");
    p.mark("thinking");
    p.finish(true);
    const s = usePipeline.getState();
    expect(s.stage).toBe("applied");
    expect(s.runs).toHaveLength(1);
    expect(s.runs[0]).toMatchObject({ source: "whisper", ok: true });
  });

  it("averages the last 5 successful runs per source", () => {
    const run = (source: PipelineRun["source"], latencyMs: number, ok = true): PipelineRun => ({
      source,
      ok,
      latencyMs,
      listenMs: null,
      transcribeMs: null,
      agentMs: null,
    });
    const runs = [run("browser", 9999), ...[1000, 1100, 1200, 1300, 1400].map((ms) => run("browser", ms)), run("browser", 50, false), run("whisper", 2000)];
    expect(averageLatency(runs, "browser")).toBe(1200);
    expect(averageLatency(runs, "whisper")).toBe(2000);
    expect(averageLatency(runs, "typed")).toBeNull();
  });

  it("cancel drops the run without recording it", () => {
    usePipeline.getState().begin("browser", "listening");
    usePipeline.getState().cancel();
    expect(usePipeline.getState()).toMatchObject({ stage: "idle", runs: [] });
  });
});

vi.mock("@/lib/ai", async (orig) => ({ ...(await orig<typeof import("@/lib/ai")>()), transcribeAudio: vi.fn() }));
const mockedTranscribe = vi.mocked(transcribeAudio);

function upload(blob: Blob | null, language?: string) {
  const form = new FormData();
  if (blob) form.append("audio", blob, "speech");
  if (language) form.append("language", language);
  return new Request("http://localhost/api/transcribe", { method: "POST", body: form });
}

describe("POST /api/transcribe", () => {
  afterEach(() => mockedTranscribe.mockReset());
  const clip = () => new Blob([new Uint8Array(2000)], { type: "audio/webm;codecs=opus" });

  it("forwards the clip with the right filename and language", async () => {
    mockedTranscribe.mockResolvedValueOnce({ text: "make the logo bigger", language: "english", durationSec: 1.4, model: "w" });
    const res = await POST(upload(clip(), "en"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ text: "make the logo bigger", language: "english" });
    expect(mockedTranscribe.mock.calls[0][0]).toMatchObject({ filename: "speech.webm", language: "en" });
  });

  it("auto language sends no language param", async () => {
    mockedTranscribe.mockResolvedValueOnce({ text: "x", language: "urdu", durationSec: 1, model: "w" });
    await POST(upload(clip(), "auto"));
    expect(mockedTranscribe.mock.calls[0][0].language).toBeUndefined();
  });

  it("rejects missing, empty, oversized and non-audio uploads", async () => {
    expect((await POST(upload(null))).status).toBe(400);
    expect((await POST(upload(new Blob([], { type: "audio/webm" })))).status).toBe(400);
    expect((await POST(upload(new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)], { type: "audio/webm" })))).status).toBe(413);
    expect((await POST(upload(new Blob(["hi"], { type: "text/plain" })))).status).toBe(415);
    expect((await POST(upload(clip(), "fr"))).status).toBe(400);
    expect(mockedTranscribe).not.toHaveBeenCalled();
  });

  it("passes rate limits through as 429", async () => {
    mockedTranscribe.mockRejectedValueOnce(new RateLimitError(5));
    const res = await POST(upload(clip()));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("5");
  });
});
