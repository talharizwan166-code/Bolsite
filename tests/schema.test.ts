import { describe, expect, it } from "vitest";
import { SiteSchema } from "@/lib/schema";
import { sampleSite } from "@/lib/sample-site";
import { getIcon, ICONS } from "@/lib/icons";

describe("SiteSchema", () => {
  it("accepts the sample bakery site", () => {
    const result = SiteSchema.safeParse(sampleSite);
    if (!result.success) console.error(result.error.issues);
    expect(result.success).toBe(true);
    console.log("valid");
  });

  it("rejects a bad hex colour", () => {
    const bad = { ...sampleSite, theme: { ...sampleSite.theme, primary: "pink" } };
    expect(SiteSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an unknown section type", () => {
    const bad = { ...sampleSite, sections: [{ id: "abcd1", type: "carousel", style: { align: "left", padding: "md" }, props: {} }] };
    expect(SiteSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects duplicate section ids", () => {
    const dup = { ...sampleSite, sections: [sampleSite.sections[0], sampleSite.sections[0]] };
    expect(SiteSchema.safeParse(dup).success).toBe(false);
  });
});

describe("getIcon", () => {
  it("resolves names case-insensitively and falls back", () => {
    expect(getIcon("Cake")).toBe(ICONS.cake);
    expect(getIcon("ShieldCheck")).toBe(ICONS["shield-check"]);
    expect(getIcon("does-not-exist")).toBe(ICONS.sparkles);
  });
});
