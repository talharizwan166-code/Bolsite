import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSystemPrompt, formatHistory, runAgent } from "@/lib/agent";
import { callAgent } from "@/lib/ai";
import { describeFocus, focusAfter, historyResult } from "@/lib/context";
import { hue, matchExpected, parseCommandsMd, parsePattern } from "@/lib/eval/commands";
import { applyOperations } from "@/lib/operations";
import { sampleSite } from "@/lib/sample-site";
import { detectSizeIntent, enforceSizeSteps, stepSize } from "@/lib/size-rules";
import { useEditorStore } from "@/lib/store";
import type { AgentAction } from "@/lib/tools";

const props = (sectionId: string, p: Record<string, unknown>): AgentAction => ({ op: "update_section_props", args: { sectionId, props: p } });

describe("size intent + one-step enforcement", () => {
  it("detects English, Roman Urdu and Urdu size words", () => {
    expect(detectSizeIntent("make the logo bigger")).toEqual({ direction: 1, steps: 1 });
    expect(detectSizeIntent("heading ko bara karo")).toEqual({ direction: 1, steps: 1 });
    expect(detectSizeIntent("logo bohat bara karo")).toEqual({ direction: 1, steps: 2 });
    expect(detectSizeIntent("isko chhota karo")).toEqual({ direction: -1, steps: 1 });
    expect(detectSizeIntent("لوگو بڑا کرو")).toEqual({ direction: 1, steps: 1 });
    expect(detectSizeIntent("logo bigger and heading smaller")).toBeNull();
    expect(detectSizeIntent("change the heading to Fresh Bakes")).toBeNull();
  });

  it("steps along a scale and clamps at the ends", () => {
    expect(stepSize(["sm", "md", "lg", "xl"], "md", { direction: 1, steps: 1 })).toBe("lg");
    expect(stepSize(["sm", "md", "lg", "xl"], "lg", { direction: 1, steps: 2 })).toBe("xl");
    expect(stepSize(["sm", "md", "lg", "xl"], "sm", { direction: -1, steps: 1 })).toBe("sm");
  });

  it("corrects a skipped level (logo md → xl becomes lg)", () => {
    const r = enforceSizeSteps([props("sec_nav01", { logoSize: "xl" })], sampleSite, detectSizeIntent("make the logo bigger"));
    expect(r.actions[0]).toEqual(props("sec_nav01", { logoSize: "lg" }));
    expect(r.adjustments).toHaveLength(1);
  });

  it("corrects the wrong direction and leaves other props alone", () => {
    const r = enforceSizeSteps(
      [props("sec_hero01", { headingSize: "2xl", heading: "Hi" })],
      sampleSite,
      detectSizeIntent("heading chhota karo"),
    );
    expect(r.actions[0]).toEqual(props("sec_hero01", { headingSize: "lg", heading: "Hi" }));
  });

  it("also covers style padding, and keeps correct values untouched", () => {
    const pad: AgentAction = { op: "update_section_style", args: { sectionId: "sec_footer01", style: { padding: "sm" } } };
    const r = enforceSizeSteps([pad, props("sec_nav01", { logoSize: "lg" })], sampleSite, detectSizeIntent("bigger"));
    expect(r.actions[0]).toEqual({ op: "update_section_style", args: { sectionId: "sec_footer01", style: { padding: "lg" } } });
    expect(r.actions[1]).toEqual(props("sec_nav01", { logoSize: "lg" }));
  });

  it("does nothing without a clear size intent", () => {
    const acts = [props("sec_nav01", { logoSize: "xl" })];
    expect(enforceSizeSteps(acts, sampleSite, null).actions).toEqual(acts);
  });
});

describe("focus (last edited section)", () => {
  const after = (ops: AgentAction[]) => applyOperations(sampleSite, ops);

  it("follows the last section an edit touched", () => {
    const ops = [props("sec_nav01", { logoSize: "lg" }), props("sec_hero01", { heading: "Hi" })];
    expect(focusAfter(ops, sampleSite, after(ops), null)).toBe("sec_hero01");
  });

  it("moves to a newly added section", () => {
    const ops: AgentAction[] = [{ op: "add_section", args: { type: "about", props: { title: "Us", text: "We bake." } } }];
    const next = after(ops);
    expect(focusAfter(ops, sampleSite, next, "sec_nav01")).toBe(next.sections.at(-1)!.id);
  });

  it("is unchanged by theme edits and lost when the focused section is removed", () => {
    const theme: AgentAction[] = [{ op: "set_theme", args: { primary: "#000000" } }];
    expect(focusAfter(theme, sampleSite, after(theme), "sec_nav01")).toBeUndefined();
    const rm: AgentAction[] = [{ op: "remove_section", args: { sectionId: "sec_nav01" } }];
    expect(focusAfter(rm, sampleSite, after(rm), "sec_nav01")).toBeNull();
  });

  it("is described with its type for the prompt", () => {
    expect(describeFocus(sampleSite, "sec_nav01")).toBe("sec_nav01 (navbar)");
    expect(describeFocus(sampleSite, "gone")).toBe("none");
  });
});

describe("store: focus + multi-step commands", () => {
  beforeEach(() => useEditorStore.getState().resetSite(sampleSite));

  it("tracks lastEditedSectionId after applying edits", () => {
    useEditorStore.getState().applyOperations([props("sec_nav01", { logoSize: "lg" })]);
    expect(useEditorStore.getState().lastEditedSectionId).toBe("sec_nav01");
    useEditorStore.getState().applyOperations([{ op: "set_theme", args: { primary: "#111111" } }]);
    expect(useEditorStore.getState().lastEditedSectionId).toBe("sec_nav01");
  });

  it("a multi-step command (add a menu + darker theme) is ONE undo step", () => {
    const ops: AgentAction[] = [
      {
        op: "add_section",
        args: { type: "menu", props: { title: "Cakes", items: [1, 2, 3, 4].map((n) => ({ name: `Cake ${n}`, description: "", price: "Rs 900" })) } },
      },
      { op: "set_theme", args: { background: "#1F1020", text: "#FCE7F3" } },
    ];
    expect(useEditorStore.getState().applyOperations(ops, "add a menu with 4 cakes and make the whole site darker")).toEqual({ ok: true });
    expect(useEditorStore.getState().past).toHaveLength(1);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().site).toBe(sampleSite);
  });
});

describe("history + prompt", () => {
  it("summarises what a command did", () => {
    expect(historyResult({ actions: [props("sec_nav01", { logoSize: "lg" })] })).toBe('update_section_props sec_nav01 {"logoSize":"lg"}');
    expect(historyResult({ clarification: { question: "Which colour?", options: ["Buttons", "Background"] } })).toBe(
      'asked "Which colour?" options: Buttons | Background',
    );
  });

  it("puts the focus, the history and the props list into the system prompt", () => {
    const p = buildSystemPrompt({
      command: "make it bigger",
      site: sampleSite,
      lastEditedSectionId: "sec_nav01",
      history: [{ command: "make the logo red", result: 'update_section_props sec_nav01 {"logoText":"x"}' }],
    });
    expect(p).toContain("Last edited section: sec_nav01 (navbar)");
    expect(p).toContain('- "make the logo red" → update_section_props sec_nav01');
    expect(p).toContain("logoSize sm→md→lg→xl");
    expect(p).toContain("## Section props");
    expect(formatHistory([])).toBe("none");
  });
});

vi.mock("@/lib/ai", async (orig) => ({ ...(await orig<typeof import("@/lib/ai")>()), callAgent: vi.fn() }));
const mockedCall = vi.mocked(callAgent);

describe("runAgent enforces one size step", () => {
  afterEach(() => mockedCall.mockReset());
  it("rewrites a skipped level before returning", async () => {
    mockedCall.mockResolvedValueOnce({
      toolCalls: [{ id: "a", name: "update_section_props", args: { sectionId: "sec_nav01", props: { logoSize: "xl" } }, rawArgs: "" }],
      text: null,
      model: "t",
      assistantMessage: { role: "assistant", content: null },
    });
    const res = await runAgent({ command: "isko bara karo", site: sampleSite, lastEditedSectionId: "sec_nav01", history: [] });
    expect(res.operations).toEqual([props("sec_nav01", { logoSize: "lg" })]);
    expect(res.meta.adjustments).toHaveLength(1);
  });
});

describe("tests/commands.md + matcher", () => {
  const cases = parseCommandsMd(readFileSync("tests/commands.md", "utf8"));

  it("has at least 15 cases with valid patterns", () => {
    expect(cases.length).toBeGreaterThanOrEqual(15);
    for (const c of cases) for (const alt of c.expected.split("||")) for (const p of alt.split(";")) expect(() => parsePattern(p)).not.toThrow();
    expect(cases.find((c) => c.id === "E3")).toMatchObject({ lastEditedSectionId: "sec_nav01" });
  });

  it("matches ops, values, colours and alternatives", () => {
    expect(hue("#2563EB")).toBeGreaterThan(200);
    expect(matchExpected("update_section_props(sec_nav01){logoSize=lg}", [props("sec_nav01", { logoSize: "lg" })], sampleSite).pass).toBe(true);
    expect(matchExpected("update_section_props(sec_nav01){logoSize=lg}", [props("sec_nav01", { logoSize: "xl" })], sampleSite).pass).toBe(false);
    expect(matchExpected("set_theme{primary=hue:blue}", [{ op: "set_theme", args: { primary: "#1E3A8A" } }], sampleSite).pass).toBe(true);
    expect(matchExpected("set_theme{background=darker}", [{ op: "set_theme", args: { background: "#2A1A22" } }], sampleSite).pass).toBe(true);
    expect(matchExpected("add_section{type=menu, items#=2}", [{ op: "add_section", args: { type: "menu", props: { title: "x", items: [{}, {}] } } }] as AgentAction[], sampleSite).pass).toBe(true);
    expect(matchExpected("undo || ask_clarification", [{ op: "undo" }], sampleSite).pass).toBe(true);
  });
});

describe("multi-part commands get follow-up turns", () => {
  afterEach(() => mockedCall.mockReset());
  const reply = (calls: { id: string; name: string; args: unknown }[]) => ({
    toolCalls: calls.map((c) => ({ ...c, rawArgs: JSON.stringify(c.args) })),
    text: null,
    model: "t",
    assistantMessage: { role: "assistant" as const, content: null },
  });
  const menu = { type: "menu", props: { title: "Cakes", items: [{ name: "A", description: "", price: "Rs 1" }] } };

  it("adds the missing part the model returns in the follow-up", async () => {
    mockedCall
      .mockResolvedValueOnce(reply([{ id: "a", name: "add_section", args: menu }]))
      .mockResolvedValueOnce(reply([{ id: "b", name: "set_theme", args: { background: "#1F1020", text: "#FCE7F3" } }]))
      .mockResolvedValueOnce(reply([{ id: "c", name: "finish", args: {} }]));
    const res = await runAgent({ command: "add a menu and make the site darker", site: sampleSite, history: [] });
    expect(res.operations.map((o) => o.op)).toEqual(["add_section", "set_theme"]);
    expect(res.meta.rounds).toBe(2);
    expect(mockedCall.mock.calls[1][0].tools.map((t) => t.function.name)).toContain("finish");
  });

  it("stops when the model calls finish, and drops invalid follow-up edits", async () => {
    mockedCall
      .mockResolvedValueOnce(reply([{ id: "a", name: "add_section", args: menu }]))
      .mockResolvedValueOnce(reply([{ id: "b", name: "finish", args: {} }]));
    expect((await runAgent({ command: "add a menu, thanks", site: sampleSite, history: [] })).operations).toHaveLength(1);

    mockedCall
      .mockResolvedValueOnce(reply([{ id: "a", name: "add_section", args: menu }]))
      .mockResolvedValueOnce(reply([{ id: "b", name: "remove_section", args: { sectionId: "nope" } }]));
    expect((await runAgent({ command: "add a menu and more", site: sampleSite, history: [] })).operations).toHaveLength(1);
  });

  it("keeps going for several items (max 2 extra turns)", async () => {
    const item = (n: number) => ({ id: `i${n}`, name: "add_list_item", args: { sectionId: "sec_menu01", listKey: "items", value: { name: `Cake ${n}`, description: "", price: "Rs 1" } } });
    mockedCall.mockResolvedValueOnce(reply([item(1)])).mockResolvedValueOnce(reply([item(2)])).mockResolvedValueOnce(reply([item(3)])).mockResolvedValueOnce(reply([item(4)]));
    const res = await runAgent({ command: "menu mein teen cheezein aur daalo", site: sampleSite, history: [] });
    expect(res.operations).toHaveLength(3);
    expect(mockedCall).toHaveBeenCalledTimes(3);
  });

  it("single-part commands make only one call", async () => {
    mockedCall.mockResolvedValueOnce(reply([{ id: "a", name: "add_section", args: menu }]));
    await runAgent({ command: "add a menu", site: sampleSite, history: [] });
    expect(mockedCall).toHaveBeenCalledTimes(1);
  });
});

describe("Week 6 command patterns", () => {
  const cases = parseCommandsMd(readFileSync("tests/commands.md", "utf8"));
  it("has the 20 Urdu / Roman Urdu cases, with escaped || alternatives parsed", () => {
    expect(cases.filter((c) => c.id.startsWith("U"))).toHaveLength(20);
    expect(cases.find((c) => c.id === "U4")!.expected).toBe("add_list_item(sec_menu01)*3 || update_section_props(sec_menu01){items#=9}");
    expect(cases.find((c) => c.id === "U18")).toMatchObject({ siteLanguage: "urdu" });
  });

  it("supports counts, null and Urdu-script values", () => {
    const add = (n: number): AgentAction[] =>
      Array.from({ length: n }, () => ({ op: "add_list_item", args: { sectionId: "sec_menu01", listKey: "items", value: {} } }) as AgentAction);
    expect(matchExpected("add_list_item(sec_menu01)*3", add(3), sampleSite).pass).toBe(true);
    expect(matchExpected("add_list_item(sec_menu01)*3", add(1), sampleSite).pass).toBe(false);
    expect(matchExpected("update_section_props(sec_hero01){imageUrl=null}", [props("sec_hero01", { imageUrl: null })], sampleSite).pass).toBe(true);
    expect(matchExpected("update_section_props(sec_hero01){heading=urdu}", [props("sec_hero01", { heading: "تازہ مٹھائی" })], sampleSite).pass).toBe(true);
    expect(matchExpected("update_section_props(sec_hero01){heading=urdu}", [props("sec_hero01", { heading: "Taaza" })], sampleSite).pass).toBe(false);
  });
});
