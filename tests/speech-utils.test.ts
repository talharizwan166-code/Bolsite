import { describe, expect, it } from "vitest";
import { isTextInput, readResults, toSpeechError, utteranceText, type ResultListLike } from "@/lib/voice/speech-utils";

const result = (transcript: string, isFinal: boolean) => Object.assign([{ transcript }], { isFinal });

describe("readResults", () => {
  it("splits final and interim phrases", () => {
    const list: ResultListLike = [result(" make a website ", true), result("for a bakery", true), result("with a pink", false)];
    expect(readResults(list)).toEqual({ final: "make a website for a bakery", interim: "with a pink" });
  });

  it("skips empty results", () => {
    expect(readResults([result("  ", true), result("", false)])).toEqual({ final: "", interim: "" });
  });
});

describe("utteranceText", () => {
  it("keeps leftover interim words instead of dropping them", () => {
    expect(utteranceText("make the logo", "bigger")).toBe("make the logo bigger");
    expect(utteranceText("", "  undo ")).toBe("undo");
    expect(utteranceText("", "")).toBe("");
  });
});

describe("toSpeechError", () => {
  it("maps both Web Speech and getUserMedia permission errors to not-allowed", () => {
    for (const raw of ["not-allowed", "service-not-allowed", "NotAllowedError"]) {
      expect(toSpeechError(raw).code).toBe("not-allowed");
    }
    expect(toSpeechError("not-allowed").message).toMatch(/microphone/i);
  });

  it("falls back to unknown", () => {
    expect(toSpeechError("something-new").code).toBe("unknown");
  });
});

describe("isTextInput", () => {
  const el = (tagName: string, extra: Record<string, unknown> = {}) => ({ tagName, isContentEditable: false, ...extra }) as unknown as Element;

  it("treats text fields as typing targets", () => {
    expect(isTextInput(el("TEXTAREA"))).toBe(true);
    expect(isTextInput(el("INPUT", { type: "text" }))).toBe(true);
    expect(isTextInput(el("DIV", { isContentEditable: true }))).toBe(true);
  });

  it("lets Space start listening on buttons, checkboxes and the page", () => {
    expect(isTextInput(el("BUTTON"))).toBe(false);
    expect(isTextInput(el("INPUT", { type: "checkbox" }))).toBe(false);
    expect(isTextInput(null)).toBe(false);
  });
});

describe("spaceIsTaken", () => {
  const el = (tag: string, attrs: Record<string, string> = {}) =>
    ({
      tagName: tag,
      isContentEditable: false,
      type: attrs.type ?? "",
      hasAttribute: (n: string) => n in attrs,
      getAttribute: (n: string) => attrs[n] ?? null,
    }) as unknown as Element;

  it("leaves Space to text fields, drag handles and toggles, not to plain buttons", async () => {
    const { spaceIsTaken } = await import("@/lib/voice/speech-utils");
    expect(spaceIsTaken(el("TEXTAREA"))).toBe(true);
    expect(spaceIsTaken(el("BUTTON", { "aria-roledescription": "sortable" }))).toBe(true);
    expect(spaceIsTaken(el("BUTTON", { role: "switch" }))).toBe(true);
    expect(spaceIsTaken(el("BUTTON"))).toBe(false);
    expect(spaceIsTaken(null)).toBe(false);
  });
});
