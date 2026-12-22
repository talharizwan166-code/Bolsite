import { describe, expect, it } from "vitest";
import { isSafeHref, isSafeImageUrl, safeHref } from "@/lib/safe-url";

describe("safe links (published sites run on BolSite's own domain)", () => {
  it("allows normal links", () => {
    for (const href of ["https://example.com", "http://example.com/x?y=1", "mailto:hi@example.com", "tel:+923001234567", "https://wa.me/923001234567", "#menu", "/s/sugar-bakery", "menu.html", "sms:+923001234567"]) {
      expect(isSafeHref(href), href).toBe(true);
    }
  });

  it("blocks script and data links, including obfuscated ones", () => {
    for (const href of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "\u0001javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "//evil.example",
      "/\\evil.example",
      "file:///etc/passwd",
      "",
    ]) {
      expect(isSafeHref(href), JSON.stringify(href)).toBe(false);
    }
    expect(safeHref("javascript:alert(1)")).toBe("#");
    expect(safeHref("https://ok.example")).toBe("https://ok.example");
  });

  it("images must be https", () => {
    expect(isSafeImageUrl("https://picsum.photos/seed/cake/800/600")).toBe(true);
    expect(isSafeImageUrl("http://example.com/a.jpg")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("data:image/svg+xml,<svg onload=alert(1)>")).toBe(false);
  });
});

describe("the site schema refuses unsafe links and images", async () => {
  const { SiteSchema } = await import("@/lib/schema");
  const { sampleSite } = await import("@/lib/sample-site");
  const navbar = sampleSite.sections.find((s) => s.type === "navbar")!;
  const withLink = (href: string) => ({ ...sampleSite, sections: sampleSite.sections.map((s) => (s.id === navbar.id ? { ...s, props: { ...s.props, links: [{ label: "x", href }] } } : s)) });
  it("javascript: and data: links are rejected, normal ones kept", () => {
    expect(SiteSchema.safeParse(withLink("javascript:alert(document.cookie)")).success).toBe(false);
    expect(SiteSchema.safeParse(withLink("data:text/html,x")).success).toBe(false);
    expect(SiteSchema.safeParse(withLink("#menu")).success).toBe(true);
    expect(SiteSchema.safeParse(withLink("https://instagram.com/bakery")).success).toBe(true);
  });
  it("images must be https", () => {
    const hero = sampleSite.sections.find((s) => s.type === "hero")!;
    const site = { ...sampleSite, sections: sampleSite.sections.map((s) => (s.id === hero.id ? { ...s, props: { ...s.props, imageUrl: "http://example.com/x.jpg" } } : s)) };
    expect(SiteSchema.safeParse(site).success).toBe(false);
  });
});

describe("the public AI routes are rate-limited per IP", async () => {
  const agent = await import("@/app/api/agent/route");
  it("/api/agent: the 13th request in a minute from one IP gets 429 (without calling the AI)", async () => {
    const send = (ip: string) => agent.POST(new Request("http://localhost/api/agent", { method: "POST", headers: { "x-forwarded-for": ip }, body: "{}" }));
    for (let i = 0; i < 12; i++) expect((await send("203.0.113.50")).status).toBe(400); // invalid body, rejected before any AI call
    const limited = await send("203.0.113.50");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("60");
    expect(await limited.json()).toMatchObject({ code: "rate_limited" });
    expect((await send("198.51.100.77")).status).toBe(400); // another visitor is not affected
  });
});
