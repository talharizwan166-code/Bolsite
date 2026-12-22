import { expect, test, type Page } from "@playwright/test";

/**
 * Voice input with a fake SpeechRecognition (no real mic, no Google speech service, no Groq):
 * start() streams an interim phrase, stop() finalises it and ends, like Chrome does on release.
 * Modes: "slow" finalises 900 ms after stop(); "hang" never ends after stop(); "early-end" ends the first
 * recognizer by itself while the button is still held (Chrome does this), the second one hears the rest.
 */
type FakeMode = "ok" | "denied" | "slow" | "hang" | "early-end";
async function installFakeSpeech(page: Page, mode: FakeMode) {
  await page.addInitScript((mode) => {
    let instances = 0;
    class FakeRecognition {
      private n = ++instances;
      constructor() {
        (window as unknown as { __recognizers: number }).__recognizers = instances;
      }
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onstart: (() => void) | null = null;
      onaudiostart: (() => void) | null = null;
      private ended = false;
      private emit(text: string, isFinal: boolean) {
        this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal })] });
      }
      start() {
        (window as unknown as { __lastLang: string }).__lastLang = this.lang;
        if (mode === "denied") {
          setTimeout(() => {
            this.onerror?.({ error: "not-allowed" });
            this.finish();
          }, 20);
          return;
        }
        setTimeout(() => {
          this.onstart?.();
          this.onaudiostart?.();
        }, 10);
        if (mode === "early-end" && this.n === 1) {
          setTimeout(() => this.emit("make the logo", true), 50);
          setTimeout(() => this.finish(), 120);
          return;
        }
        const words = mode === "early-end" ? "bigger" : "make the logo";
        setTimeout(() => !this.ended && this.emit(words, false), 50);
      }
      stop() {
        if (this.ended || mode === "hang") return;
        const words = mode === "early-end" ? "bigger" : "make the logo bigger";
        setTimeout(
          () => {
            this.emit(words, true);
            this.finish();
          },
          mode === "slow" ? 900 : 30,
        );
      }
      abort() {
        this.finish();
      }
      private finish() {
        if (this.ended) return;
        this.ended = true;
        this.onend?.();
      }
    }
    Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true });
    Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true });
    // A silent, permission-free stream for the level meter.
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  }, mode);
}

async function openEditor(page: Page) {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  // Editing (and push-to-talk) starts once the saved project is open; the save status appears then.
  await expect(page.getByTestId("save-status")).toBeVisible();
}

test("hold Space, speak, release: the transcript is sent to the agent and applied", async ({ page }) => {
  await installFakeSpeech(page, "ok");
  let sentCommand = "";
  await page.route("**/api/agent", async (route) => {
    sentCommand = (route.request().postDataJSON() as { command: string }).command;
    await route.fulfill({
      json: {
        operations: [{ op: "update_section_props", args: { sectionId: "sec_nav01", props: { logoSize: "xl" } } }],
        message: "Updated navbar logo size",
        meta: { ms: 300, rounds: 1 },
      },
    });
  });
  await openEditor(page);

  const mic = page.getByRole("button", { name: "Hold to talk" });
  await expect(mic).toBeEnabled();

  await page.keyboard.down("Space");
  await expect(page.getByTestId("voice-transcript")).toContainText("make the logo");
  await expect(page.getByRole("button", { name: /release to send/ })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => (window as unknown as { __lastLang: string }).__lastLang)).toBe("en-US");
  await page.keyboard.up("Space");

  const log = page.getByRole("list", { name: "Command log" });
  await expect(log).toContainText("make the logo bigger");
  await expect(log).toContainText("Updated navbar logo size");
  expect(sentCommand).toBe("make the logo bigger");
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
});

test("holding the mic button with the pointer works too, and Space types in the command box", async ({ page }) => {
  await installFakeSpeech(page, "ok");
  let calls = 0;
  await page.route("**/api/agent", (route) => {
    calls++;
    return route.fulfill({ json: { operations: [], message: "" } });
  });
  await openEditor(page);

  // Space inside the text box must type, not listen.
  await page.getByRole("textbox", { name: "Command" }).click();
  await page.keyboard.type("a b");
  await expect(page.getByRole("textbox", { name: "Command" })).toHaveValue("a b");
  await expect(page.getByTestId("voice-transcript")).toHaveCount(0);

  const mic = page.getByRole("button", { name: "Hold to talk" });
  const box = (await mic.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByTestId("voice-transcript")).toContainText("make the logo");
  await page.mouse.up();
  await expect.poll(() => calls).toBe(1);
});

test("microphone permission denied shows a clear toast and sends nothing", async ({ page }) => {
  await installFakeSpeech(page, "denied");
  let calls = 0;
  await page.route("**/api/agent", (route) => {
    calls++;
    return route.fulfill({ json: { operations: [], message: "" } });
  });
  await openEditor(page);

  await page.keyboard.down("Space");
  await expect(page.getByText(/Microphone access is blocked/)).toBeVisible();
  await page.keyboard.up("Space");
  await page.waitForTimeout(300);
  expect(calls).toBe(0);
});

test("browsers with neither speech recognition nor recording get a friendly notice", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
    Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
    Object.defineProperty(window, "MediaRecorder", { value: undefined, configurable: true });
  });
  await openEditor(page);
  await expect(page.getByTestId("voice-unsupported")).toContainText("Voice isn’t available in this browser");
  await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(0);
});

/** A fake MediaRecorder that produces a tiny webm blob, so Whisper mode runs without a real mic. */
async function installFakeRecorder(page: Page, { noSpeechApi = false } = {}) {
  await page.addInitScript((noSpeechApi) => {
    class FakeMediaRecorder {
      static isTypeSupported = (t: string) => t.startsWith("audio/webm");
      state: "inactive" | "recording" = "inactive";
      mimeType = "audio/webm;codecs=opus";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        setTimeout(() => {
          this.ondataavailable?.({ data: new Blob([new Uint8Array(4000)], { type: this.mimeType }) });
          this.onstop?.();
        }, 20);
      }
    }
    Object.defineProperty(window, "MediaRecorder", { value: FakeMediaRecorder, configurable: true });
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    if (noSpeechApi) {
      Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
      Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
    }
    localStorage.setItem("bolsite:settings", JSON.stringify({ state: { voiceEngine: noSpeechApi ? "browser" : "whisper", voiceLanguage: "ur" }, version: 1 }));
  }, noSpeechApi);
}

test("Whisper mode: record → /api/transcribe → transcript → agent, with a timed status line", async ({ page }) => {
  await installFakeRecorder(page);
  let language: string | null = null;
  let audioType = "";
  await page.route("**/api/transcribe", async (route) => {
    const body = route.request().postDataBuffer()!.toString("latin1");
    language = /name="language"\r\n\r\n(\w+)/.exec(body)?.[1] ?? null;
    audioType = /Content-Type: (audio\/[\w;=]+)/.exec(body)?.[1] ?? "";
    await new Promise((r) => setTimeout(r, 150));
    await route.fulfill({ json: { text: "logo bara karo", language: "urdu", ms: 150 } });
  });
  let sent = "";
  await page.route("**/api/agent", async (route) => {
    sent = (route.request().postDataJSON() as { command: string }).command;
    await route.fulfill({
      json: {
        operations: [{ op: "update_section_props", args: { sectionId: "sec_nav01", props: { logoSize: "xl" } } }],
        message: "Updated navbar logo size",
        meta: { ms: 300, rounds: 1 },
      },
    });
  });
  await openEditor(page);
  await expect(page.getByTestId("voice-panel")).toHaveAttribute("data-engine", "whisper");

  await page.keyboard.down("Space");
  await expect(page.getByTestId("voice-transcript")).toContainText("Recording");
  await expect(page.getByTestId("voice-status")).toHaveAttribute("data-stage", "listening");
  await page.waitForTimeout(500);
  await page.keyboard.up("Space");

  await expect(page.getByTestId("voice-status")).toHaveAttribute("data-stage", "applied");
  await expect(page.getByTestId("voice-status")).toContainText(/Listening.*Transcribing.*Thinking.*Applied/);
  await expect(page.getByTestId("voice-heard")).toHaveText("logo bara karo");
  expect(sent).toBe("logo bara karo");
  expect(language).toBe("ur");
  expect(audioType).toContain("audio/webm");

  // The settings popover shows the Whisper average.
  await page.getByRole("button", { name: "Voice settings" }).click();
  await expect(page.getByRole("radio", { name: "Whisper (accurate)" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("latency-averages")).toContainText(/Whisper\s*\d+\.\d+ s/);
});

test("without the Web Speech API the mic falls back to Whisper automatically", async ({ page }) => {
  await installFakeRecorder(page, { noSpeechApi: true });
  await openEditor(page);
  await expect(page.getByTestId("voice-panel")).toHaveAttribute("data-engine", "whisper");
  await expect(page.getByTestId("voice-fallback")).toBeVisible();
});

test("a Whisper rate limit shows a toast and applies nothing", async ({ page }) => {
  await installFakeRecorder(page);
  await page.route("**/api/transcribe", (route) =>
    route.fulfill({ status: 429, json: { error: "The AI is busy (rate limit). Try again in 7 s.", code: "rate_limited" } }),
  );
  let agentCalls = 0;
  await page.route("**/api/agent", (route) => {
    agentCalls++;
    return route.fulfill({ json: { operations: [], message: "" } });
  });
  await openEditor(page);
  await page.keyboard.down("Space");
  await page.waitForTimeout(500);
  await page.keyboard.up("Space");
  await expect(page.getByText(/rate limit/).first()).toBeVisible();
  await expect(page.getByTestId("voice-status")).toHaveAttribute("data-stage", "error");
  expect(agentCalls).toBe(0);
});

async function sendsAfterSpaceHold(page: Page, mode: FakeMode, holdMs: number) {
  await installFakeSpeech(page, mode);
  const sent: string[] = [];
  await page.route("**/api/agent", (route) => {
    sent.push((route.request().postDataJSON() as { command: string }).command);
    return route.fulfill({ json: { operations: [], message: "" } });
  });
  await openEditor(page);
  await page.keyboard.down("Space");
  await page.waitForTimeout(holdMs);
  // "early-end": keep holding until the browser really ended the first session and the hook restarted it.
  // (Timers can fire late on a busy machine; releasing first would test a different scenario.)
  if (mode === "early-end") await page.waitForFunction(() => (window as unknown as { __recognizers?: number }).__recognizers === 2);
  await page.keyboard.up("Space");
  return sent;
}

test("a final result that arrives late after release is still sent (not 'I didn't catch that')", async ({ page }) => {
  const sent = await sendsAfterSpaceHold(page, "slow", 300);
  await expect(page.getByText("Finishing…")).toBeVisible();
  await expect.poll(() => sent).toEqual(["make the logo bigger"]);
  await expect(page.getByText(/didn't catch that/)).toHaveCount(0);
});

test("if the browser never ends after release, the interim words are sent after the 1.5 s grace", async ({ page }) => {
  const sent = await sendsAfterSpaceHold(page, "hang", 300);
  await page.waitForTimeout(1000);
  expect(sent).toEqual([]); // still waiting inside the grace period
  await expect.poll(() => sent, { timeout: 3000 }).toEqual(["make the logo"]);
});

test("if the browser ends the session while the key is still held, it restarts and keeps the words", async ({ page }) => {
  const sent = await sendsAfterSpaceHold(page, "early-end", 400);
  await expect.poll(() => sent).toEqual(["make the logo bigger"]);
});
