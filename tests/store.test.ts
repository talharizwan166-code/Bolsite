import { beforeEach, describe, expect, it } from "vitest";
import { sampleSite } from "@/lib/sample-site";
import { HISTORY_LIMIT, useEditorStore } from "@/lib/store";

const store = useEditorStore;
const primary = () => store.getState().site.theme.primary;
const setPrimary = (hex: string) => store.getState().applyOperations([{ op: "set_theme", args: { primary: hex } }]);

beforeEach(() => {
  store.setState({ log: [] });
  store.getState().resetSite(sampleSite);
});

describe("editor store history", () => {
  it("a batch is one history step; undo/redo walk it", () => {
    const res = store.getState().applyOperations(
      [
        { op: "set_theme", args: { primary: "#2563EB" } },
        { op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Fresh Bakes" } } },
      ],
      "blue + heading",
    );
    expect(res).toEqual({ ok: true });
    expect(store.getState()).toMatchObject({ canUndo: true, canRedo: false });
    expect(store.getState().past).toHaveLength(1);

    store.getState().undo();
    expect(store.getState().site).toBe(sampleSite);
    expect(store.getState()).toMatchObject({ canUndo: false, canRedo: true });

    store.getState().redo();
    expect(primary()).toBe("#2563EB");
    expect(store.getState().log.at(-1)).toMatchObject({ text: "blue + heading", status: "ok" });
  });

  it("a failed batch keeps the site and history, and logs an error", () => {
    setPrimary("#2563EB");
    const before = store.getState().site;
    const res = store.getState().applyOperations([
      { op: "set_theme", args: { primary: "#000000" } },
      { op: "remove_section", args: { sectionId: "missing" } },
    ]);
    expect(res.ok).toBe(false);
    expect(store.getState().site).toBe(before);
    expect(store.getState().past).toHaveLength(1);
    expect(store.getState().log.at(-1)!.status).toBe("error");
  });

  it("a new edit clears the redo stack", () => {
    setPrimary("#111111");
    store.getState().undo();
    expect(store.getState().canRedo).toBe(true);
    setPrimary("#222222");
    expect(store.getState().canRedo).toBe(false);
  });

  it("caps history at the limit", () => {
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) setPrimary(`#${i.toString(16).padStart(6, "0")}`);
    expect(store.getState().past).toHaveLength(HISTORY_LIMIT);
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) store.getState().undo();
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().future).toHaveLength(HISTORY_LIMIT);
  });

  it("undo/redo with empty stacks are no-ops", () => {
    store.getState().undo();
    store.getState().redo();
    expect(store.getState().site).toBe(sampleSite);
  });
});

describe("history timeline (undoTo)", () => {
  const steps = () => store.getState().past.map((s) => s.label);

  it("each step keeps its command label and time", () => {
    store.getState().applyOperations([{ op: "set_theme", args: { primary: "#111111" } }], "make it black");
    expect(store.getState().past[0]).toMatchObject({ label: "make it black", site: sampleSite });
    expect(typeof store.getState().past[0].time).toBe("number");
  });

  it("undo to here keeps that step and moves later ones to redo, in order", () => {
    store.getState().applyOperations([{ op: "set_theme", args: { primary: "#111111" } }], "one");
    store.getState().applyOperations([{ op: "set_theme", args: { primary: "#222222" } }], "two");
    store.getState().applyOperations([{ op: "set_theme", args: { primary: "#333333" } }], "three");
    const first = store.getState().past[0].id;

    store.getState().undoTo(first);
    expect(primary()).toBe("#111111");
    expect(steps()).toEqual(["one"]);
    expect(store.getState().future.map((s) => s.label)).toEqual(["three", "two"]);

    store.getState().redo();
    expect(primary()).toBe("#222222");
    store.getState().redo();
    expect(primary()).toBe("#333333");
    expect(steps()).toEqual(["one", "two", "three"]);
  });

  it("undo all returns to the start; unknown ids are ignored", () => {
    setPrimary("#111111");
    setPrimary("#222222");
    store.getState().undoTo("nope");
    expect(primary()).toBe("#222222");
    store.getState().undoTo("start");
    expect(store.getState().site).toBe(sampleSite);
    expect(store.getState().canRedo).toBe(true);
  });
});
