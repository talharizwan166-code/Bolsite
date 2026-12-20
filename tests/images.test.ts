import { describe, expect, it } from "vitest";
import { checkToolCalls } from "@/lib/agent";
import { fixImageUrls, imageKeyword, isAllowedImageUrl } from "@/lib/images";
import { sampleSite } from "@/lib/sample-site";

const call = (name: string, args: unknown, id = name) => ({ id, name, args, rawArgs: JSON.stringify(args) });

describe("image URL replacement", () => {
  it("allows only https picsum.photos and images.unsplash.com", () => {
    expect(isAllowedImageUrl("https://picsum.photos/seed/cake/800/600")).toBe(true);
    expect(isAllowedImageUrl("https://images.unsplash.com/photo-123?w=800")).toBe(true);
    expect(isAllowedImageUrl("https://example.com/image1.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://picsum.photos.evil.com/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("http://picsum.photos/seed/cake/800/600")).toBe(false);
    expect(isAllowedImageUrl("cake.jpg")).toBe(false);
  });

  it("picks one keyword from alt text", () => {
    expect(imageKeyword("Strawberry Cream Cake")).toBe("cake");
    expect(imageKeyword("A photo of our bread")).toBe("bread");
    expect(imageKeyword("")).toBe("website");
    expect(imageKeyword("کیک")).toBe("website");
  });

  it("replaces untrusted gallery URLs with picsum seeds from the alt text, keeping trusted ones", () => {
    const fixed = fixImageUrls({
      type: "gallery",
      props: {
        title: "Our Creations",
        images: [
          { alt: "Strawberry Cream Cake", url: "https://example.com/image1.jpg" },
          { alt: "Chocolate Cake", url: "cake.jpg" },
          { alt: "Butter Croissant", url: "https://picsum.photos/id/42/800/600" },
        ],
      },
    });
    expect(fixed.props.images.map((i) => i.url)).toEqual([
      "https://picsum.photos/seed/cake/800/600",
      "https://picsum.photos/seed/cake-2/800/600",
      "https://picsum.photos/id/42/800/600",
    ]);
    expect(fixed.props.images[0].alt).toBe("Strawberry Cream Cake");
  });

  it("fixes imageUrl using the section heading and leaves link hrefs alone", () => {
    const fixed = fixImageUrls({
      sectionId: "sec_hero01",
      props: { heading: "Baked Fresh Bread", imageUrl: "https://example.com/hero.png", links: [{ label: "Menu", href: "#menu" }] },
    });
    expect(fixed.props.imageUrl).toBe("https://picsum.photos/seed/bread/800/600");
    expect(fixed.props.links[0].href).toBe("#menu");
  });

  it("is applied server-side before validation, so an invented relative path is fixed, not rejected", () => {
    const r = checkToolCalls(
      [call("add_section", { type: "gallery", props: { title: "Gallery", images: [{ alt: "Bread loaf", url: "loaf.jpg" }] } })],
      sampleSite,
    );
    expect(r.errors).toEqual([]);
    expect(r.actions[0]).toMatchObject({
      op: "add_section",
      args: { props: { images: [{ url: "https://picsum.photos/seed/loaf/800/600" }] } },
    });
  });
});

describe("picsumSrcSet", () => {
  it("offers a half-size source for Picsum URLs only", async () => {
    const { picsumSrcSet } = await import("@/lib/images");
    expect(picsumSrcSet("https://picsum.photos/id/999/900/700")).toBe(
      "https://picsum.photos/id/999/450/350 450w, https://picsum.photos/id/999/900/700 900w",
    );
    expect(picsumSrcSet("https://picsum.photos/seed/cake/800/600")).toContain("/seed/cake/400/300 400w");
    expect(picsumSrcSet("https://images.unsplash.com/photo-1")).toBeUndefined();
  });
});
