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

test("browsers without the Web Speech API get a friendly notice", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
    Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
  });
  await openEditor(page);
  await expect(page.getByTestId("voice-unsupported")).toContainText("Voice isn’t available in this browser");
  await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(0);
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
