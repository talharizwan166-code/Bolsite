import { describe, expect, it } from "vitest";
import { applyOperation } from "@/lib/operations";
import { sampleSite } from "@/lib/sample-site";
import { describeSelection, fieldEditOperation, fieldValue, parseField, validSelection } from "@/lib/selection";

const hero = sampleSite.sections[1];
const menu = sampleSite.sections[2];

describe("click-to-select helpers", () => {
  it("parses prop and list-item field paths", () => {
    expect(parseField("heading")).toEqual({ kind: "prop", key: "heading" });
    expect(parseField("items.2.name")).toEqual({ kind: "list", listKey: "items", index: 2, key: "name" });
    expect(parseField("../x")).toBeNull();
  });

  it("reads a field's current text", () => {
    expect(fieldValue(hero, "heading")).toBe("Baked fresh every morning, with love");
    expect(fieldValue(menu, "items.1.name")).toBe("Butter Croissant");
    expect(fieldValue(menu, "items.99.name")).toBeUndefined();
  });

  it("builds an undoable edit for inline text changes", () => {
    const a = fieldEditOperation("sec_hero01", "heading", "Opening Soon")!;
    expect(applyOperation(sampleSite, a).sections[1].props).toMatchObject({ heading: "Opening Soon" });
    const b = fieldEditOperation("sec_menu01", "items.1.price", "Rs 400")!;
    const next = applyOperation(sampleSite, b).sections[2].props as { items: { name: string; price: string }[] };
    expect(next.items[1]).toMatchObject({ name: "Butter Croissant", price: "Rs 400" });
  });

  it("describes the selection for the agent and drops stale ones", () => {
    expect(describeSelection(sampleSite, { sectionId: "sec_hero01", field: "heading" })).toBe(
      '{"sectionId":"sec_hero01","type":"hero","field":"heading","value":"Baked fresh every morning, with love"}',
    );
    expect(describeSelection(sampleSite, { sectionId: "sec_nav01" })).toBe('{"sectionId":"sec_nav01","type":"navbar"}');
    expect(describeSelection(sampleSite, null)).toBe("none");
    expect(validSelection(sampleSite, { sectionId: "gone" })).toBeNull();
    expect(validSelection(sampleSite, { sectionId: "sec_menu01", field: "items.50.name" })).toEqual({ sectionId: "sec_menu01" });
  });
});
