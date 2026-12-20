import { describe, expect, it } from "vitest";
import { cleanMarkup, documentHtml, escapeHtml, googleFontsUrl } from "@/lib/export";
import { staticSelector } from "@/lib/export-css";
import { sampleSite } from "@/lib/sample-site";

describe("export", () => {
  it("builds a complete standalone document", () => {
    const html = documentHtml({ site: sampleSite, body: "<div class=\"site-root\">hi</div>", css: ".site-root{color:red}" });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<html lang="en" dir="ltr">');
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toContain("<title>Sugar &amp; Crumb Bakery</title>");
    expect(html).toContain('<meta name="description" content="Small-batch cakes');
    expect(html).toContain("fonts.googleapis.com/css2?family=Poppins");
    expect(html).toContain('--font-site-poppins:"Poppins"');
    expect(html).toContain(".site-root{color:red}");
    expect(html).not.toMatch(/<script/i);
  });

  it("Urdu sites are rtl with the Urdu Google Fonts", () => {
    const site = { ...sampleSite, language: "ur" as const };
    expect(documentHtml({ site, body: "", css: "" })).toContain('<html lang="ur" dir="rtl">');
    expect(googleFontsUrl(site)).toContain("Noto+Nastaliq+Urdu");
    expect(googleFontsUrl(site)).toContain("Noto+Naskh+Arabic");
  });

  it("strips editor-only attributes and escapes text", () => {
    expect(cleanMarkup('<section data-section-id="sec_1" data-field="x" class="a" inert="">x</section>')).toBe('<section class="a">x</section>');
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  it("reduces selectors to their static structure for matching", () => {
    expect(staticSelector(".group:hover .x")).toBe(".group .x");
    expect(staticSelector(".btn:focus-visible")).toBe(".btn");
    expect(staticSelector("input::placeholder")).toBe("input");
    expect(staticSelector("::selection")).toBe("*");
    expect(staticSelector(":where(.a:hover) > ::after")).toBe(":where(.a) > *");
  });
});

describe("ensureContrast", () => {
  it("darkens a brand colour just enough to be readable as small text", async () => {
    const { contrastRatio, ensureContrast } = await import("@/lib/color");
    const pink = ensureContrast("#DB2777", "#FFF7FA", 5);
    expect(contrastRatio(pink, "#FFF7FA")).toBeGreaterThanOrEqual(5);
    expect(pink).not.toBe("#000000");
    expect(ensureContrast("#111111", "#FFFFFF")).toBe("#111111"); // already fine
    expect(contrastRatio(ensureContrast("#7C3AED", "#0B1020", 4.5), "#0B1020")).toBeGreaterThanOrEqual(4.5); // dark theme → lighten
  });
});

describe("pruneUnused", () => {
  it("drops unused @property and @keyframes, keeps used ones", async () => {
    const { pruneUnused } = await import("@/lib/export-css");
    const css = [
      "@property --tw-used { syntax: \"*\"; inherits: false }",
      "@property --tw-unused { syntax: \"*\"; inherits: false }",
      "@property --site-bg { syntax: \"<color>\"; inherits: true; initial-value: #fff }",
      ".a { color: var(--tw-used); transition: --site-bg 400ms ease }",
      "@keyframes spin { to { transform: rotate(360deg) } }",
      "@keyframes typed-caret { 50% { opacity: 0 } }",
      ".c { animation: typed-caret 0.6s steps(1) infinite }",
    ].join("\n");
    const out = pruneUnused(css);
    expect(out).toContain("--tw-used {");
    expect(out).toContain("@property --site-bg");
    expect(out).not.toContain("--tw-unused");
    expect(out).not.toContain("@keyframes spin");
    expect(out).toContain("@keyframes typed-caret");
  });
});
