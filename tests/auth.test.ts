import { describe, expect, it } from "vitest";
import { parseAuthSettings } from "@/lib/auth/providers";
import { callbackUrl, safeNext } from "@/lib/auth/redirect";

describe("safeNext (no open redirects after sign-in)", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/projects")).toBe("/projects");
    expect(safeNext("/editor?project=abc")).toBe("/editor?project=abc");
  });
  it("falls back for missing, absolute and scheme-relative targets", () => {
    for (const bad of [null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/\tx", "editor"]) {
      expect(safeNext(bad)).toBe("/editor");
    }
  });
  it("uses the given fallback", () => {
    expect(safeNext("//x", "/projects")).toBe("/projects");
  });
});

describe("callbackUrl", () => {
  it("points at /auth/callback and only adds next when it is not the default", () => {
    expect(callbackUrl("http://localhost:3000", "/editor")).toBe("http://localhost:3000/auth/callback");
    expect(callbackUrl("https://bolsite.vercel.app", "/projects")).toBe("https://bolsite.vercel.app/auth/callback?next=%2Fprojects");
  });
});

describe("parseAuthSettings (show Google only when enabled in Supabase)", () => {
  it("reads the external providers", () => {
    expect(parseAuthSettings({ external: { email: true, google: true } })).toEqual({ email: true, google: true });
    expect(parseAuthSettings({ external: { email: true, google: false } })).toEqual({ email: true, google: false });
  });
  it("treats missing or odd data as email only", () => {
    expect(parseAuthSettings(null)).toEqual({ email: true, google: false });
    expect(parseAuthSettings({ external: { google: "yes" } })).toEqual({ email: true, google: false });
  });
});
