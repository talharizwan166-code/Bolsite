import { describe, expect, it } from "vitest";
import { applyOperation, applyOperations, OperationError } from "@/lib/operations";
import { sampleSite } from "@/lib/sample-site";
import { SiteSchema } from "@/lib/schema";
import type { SiteSchema as Site } from "@/types/site";

const site = sampleSite;
const ids = (s: Site) => s.sections.map((x) => x.id);
const byType = (s: Site, type: string) => s.sections.find((x) => x.type === type)!;
const snapshot = JSON.stringify(sampleSite);

describe("operations", () => {
  it("never mutates the input site", () => {
    applyOperations(site, [
      { op: "set_theme", args: { primary: "#2563EB" } },
      { op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Hi" } } },
      { op: "add_list_item", args: { sectionId: "sec_nav01", listKey: "links", value: { label: "X", href: "#x" } } },
      { op: "move_section", args: { sectionId: "sec_hero01", direction: "down" } },
      { op: "remove_section", args: { sectionId: "sec_menu01" } },
    ]);
    expect(JSON.stringify(sampleSite)).toBe(snapshot);
  });

  it("create_site replaces everything with fresh ids and default styles", () => {
    const next = applyOperation(site, {
      op: "create_site",
      args: {
        name: "Dark Gym",
        theme: { ...site.theme, primary: "#111111" },
        sections: [{ type: "hero", props: { heading: "Lift", subheading: "", headingSize: "lg" } }],
      },
    });
    expect(next.name).toBe("Dark Gym");
    expect(next.id).not.toBe(site.id);
    expect(next.sections).toHaveLength(1);
    expect(next.sections[0].style).toEqual({ align: "left", padding: "lg" });
    expect(SiteSchema.safeParse(next).success).toBe(true);
  });

  it("add_section at start, end and after a section", () => {
    const section = { type: "about", props: { title: "About", text: "We bake." } };
    const end = applyOperation(site, { op: "add_section", args: section });
    expect(end.sections.at(-1)!.type).toBe("about");
    const start = applyOperation(site, { op: "add_section", args: { ...section, position: "start" } });
    expect(start.sections[0].type).toBe("about");
    const after = applyOperation(site, { op: "add_section", args: { ...section, position: { after: "sec_nav01" } } });
    expect(after.sections[1].type).toBe("about");
    expect(new Set(ids(after)).size).toBe(after.sections.length);
  });

  it("add_section rejects invalid props for that type", () => {
    expect(() => applyOperation(site, { op: "add_section", args: { type: "hero", props: { heading: "x" } } })).toThrow(
      /add_section: Invalid hero props/,
    );
    expect(() =>
      applyOperation(site, { op: "add_section", args: { type: "about", props: { title: "A", text: "B", colour: "red" } } }),
    ).toThrow(/Unknown prop\(s\) colour/);
  });

  it("remove_section and unknown ids", () => {
    const next = applyOperation(site, { op: "remove_section", args: { sectionId: "sec_menu01" } });
    expect(ids(next)).not.toContain("sec_menu01");
    expect(() => applyOperation(site, { op: "remove_section", args: { sectionId: "nope" } })).toThrow(/No section with id "nope"/);
  });

  it("move_section swaps neighbours and refuses at the edges", () => {
    const next = applyOperation(site, { op: "move_section", args: { sectionId: "sec_hero01", direction: "up" } });
    expect(ids(next).slice(0, 2)).toEqual(["sec_hero01", "sec_nav01"]);
    expect(() => applyOperation(site, { op: "move_section", args: { sectionId: "sec_nav01", direction: "up" } })).toThrow(
      /already at the top/,
    );
  });

  it("update_section_props shallow-merges, validates, and null removes optional props", () => {
    const next = applyOperation(site, {
      op: "update_section_props",
      args: { sectionId: "sec_hero01", props: { heading: "Fresh Bakes", imageUrl: null } },
    });
    const hero = byType(next, "hero");
    expect(hero.props).toMatchObject({ heading: "Fresh Bakes", headingSize: "xl" });
    expect("imageUrl" in hero.props).toBe(false);

    expect(() =>
      applyOperation(site, { op: "update_section_props", args: { sectionId: "sec_nav01", props: { logoSize: "huge" } } }),
    ).toThrow(/Invalid navbar props: logoSize/);
    expect(() =>
      applyOperation(site, { op: "update_section_props", args: { sectionId: "sec_nav01", props: { heading: "x" } } }),
    ).toThrow(/Unknown prop/);
  });

  it("update_section_style merges and validates", () => {
    const next = applyOperation(site, {
      op: "update_section_style",
      args: { sectionId: "sec_hero01", style: { align: "center", background: "#000000" } },
    });
    expect(byType(next, "hero").style).toEqual({ align: "center", padding: "lg", background: "#000000" });
    const cleared = applyOperation(next, {
      op: "update_section_style",
      args: { sectionId: "sec_hero01", style: { background: null } },
    });
    expect(byType(cleared, "hero").style).toEqual({ align: "center", padding: "lg" });
    expect(() =>
      applyOperation(site, { op: "update_section_style", args: { sectionId: "sec_hero01", style: { align: "middle" } } }),
    ).toThrow(OperationError);
  });

  it("list operations: update (merge), add, remove, with bounds and key checks", () => {
    const updated = applyOperation(site, {
      op: "update_list_item",
      args: { sectionId: "sec_menu01", listKey: "items", index: 1, value: { price: "Rs 500" } },
    });
    const items = byType(updated, "menu").props as { items: { name: string; price: string }[] };
    expect(items.items[1]).toMatchObject({ name: "Butter Croissant", price: "Rs 500" });

    const added = applyOperation(site, {
      op: "add_list_item",
      args: { sectionId: "sec_nav01", listKey: "links", value: { label: "About", href: "#about" } },
    });
    expect((byType(added, "navbar").props as { links: unknown[] }).links).toHaveLength(4);

    const removed = applyOperation(site, {
      op: "remove_list_item",
      args: { sectionId: "sec_nav01", listKey: "links", index: 0 },
    });
    expect((byType(removed, "navbar").props as { links: { label: string }[] }).links[0].label).toBe("Reviews");

    expect(() =>
      applyOperation(site, { op: "remove_list_item", args: { sectionId: "sec_nav01", listKey: "links", index: 9 } }),
    ).toThrow(/out of range/);
    expect(() =>
      applyOperation(site, { op: "add_list_item", args: { sectionId: "sec_hero01", listKey: "items", value: {} } }),
    ).toThrow(/hero section has no lists/);
    expect(() =>
      applyOperation(site, { op: "add_list_item", args: { sectionId: "sec_nav01", listKey: "links", value: { label: "" } } }),
    ).toThrow(/Result is not a valid site/);
  });

  it("set_theme merges and validates", () => {
    const next = applyOperation(site, { op: "set_theme", args: { primary: "#2563EB", font: "inter" } });
    expect(next.theme).toMatchObject({ primary: "#2563EB", font: "inter", radius: "lg" });
    expect(() => applyOperation(site, { op: "set_theme", args: { primary: "blue" } })).toThrow(/hex colour/);
    expect(() => applyOperation(site, { op: "set_theme", args: {} })).toThrow(/at least one/);
  });

  it("rejects unknown operations and bad argument shapes", () => {
    expect(() => applyOperation(site, { op: "delete_everything", args: {} })).toThrow(/Unknown operation/);
    expect(() => applyOperation(site, { op: "move_section", args: { sectionId: "sec_hero01" } })).toThrow(
      /Invalid arguments/,
    );
  });

  it("a batch is all-or-nothing and names the failing step", () => {
    expect(() =>
      applyOperations(site, [
        { op: "set_theme", args: { primary: "#2563EB" } },
        { op: "remove_section", args: { sectionId: "missing" } },
      ]),
    ).toThrow(/operation 2 of 2/);
  });
});

describe("editor operations (Week 5)", () => {
  it("rename_site changes only the name", () => {
    const next = applyOperation(sampleSite, { op: "rename_site", args: { name: "Crumbs" } });
    expect(next.name).toBe("Crumbs");
    expect(next.sections).toEqual(sampleSite.sections);
    expect(() => applyOperation(sampleSite, { op: "rename_site", args: { name: "  " } })).toThrow();
  });

  it("set_section_hidden hides and shows without deleting", () => {
    const hidden = applyOperation(sampleSite, { op: "set_section_hidden", args: { sectionId: "sec_menu01", hidden: true } });
    expect(hidden.sections.find((s) => s.id === "sec_menu01")!.hidden).toBe(true);
    const shown = applyOperation(hidden, { op: "set_section_hidden", args: { sectionId: "sec_menu01", hidden: false } });
    expect("hidden" in shown.sections.find((s) => s.id === "sec_menu01")!).toBe(false);
  });

  it("move_section_to moves to an exact index", () => {
    const next = applyOperation(sampleSite, { op: "move_section_to", args: { sectionId: "sec_footer01", index: 0 } });
    expect(next.sections.map((s) => s.id).slice(0, 2)).toEqual(["sec_footer01", "sec_nav01"]);
    expect(() => applyOperation(sampleSite, { op: "move_section_to", args: { sectionId: "sec_nav01", index: 6 } })).toThrow(/out of range/);
  });
});

describe("site language (Week 6)", () => {
  it("set_site_language switches to Urdu and back (English = field removed)", () => {
    const ur = applyOperation(sampleSite, { op: "set_site_language", args: { language: "ur" } });
    expect(ur.language).toBe("ur");
    const en = applyOperation(ur, { op: "set_site_language", args: { language: "en" } });
    expect("language" in en).toBe(false);
  });

  it("a new site keeps the project's language", () => {
    const ur = applyOperation(sampleSite, { op: "set_site_language", args: { language: "ur" } });
    const next = applyOperation(ur, { op: "create_site", args: { name: "نئی", theme: sampleSite.theme, sections: [] } });
    expect(next.language).toBe("ur");
  });
});

describe("duplicate_section (Week 6)", () => {
  it("inserts a deep copy with a new id right after the original", () => {
    const next = applyOperation(sampleSite, { op: "duplicate_section", args: { sectionId: "sec_menu01" } });
    expect(next.sections).toHaveLength(7);
    expect(next.sections[3].type).toBe("menu");
    expect(next.sections[3].id).not.toBe("sec_menu01");
    expect(next.sections[3].props).toEqual(next.sections[2].props);
    expect(next.sections[3].props).not.toBe(next.sections[2].props);
  });
});
