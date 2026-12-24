import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compactSite, runAgent, summarize } from "@/lib/agent";
import { callAgent, RateLimitError } from "@/lib/ai";
import { BLANK_THEME } from "@/lib/blank-site";
import { readableOn } from "@/lib/color";
import { historyResult } from "@/lib/context";
import { fieldEditOperation, fieldValue, validSelection } from "@/lib/selection";
import { ThemeSchema } from "@/lib/schema";
import { businessWhatsApp } from "@/lib/site-contact";
import { sampleSite } from "@/lib/sample-site";
import { enforceSizeSteps } from "@/lib/size-rules";
import { useEditorStore } from "@/lib/store";
import { themeToCssVars } from "@/lib/theme";
import type { AgentAction } from "@/lib/tools";
import { isTextInput } from "@/lib/voice/speech-utils";
import { submissionEmail } from "@/lib/email-template";
import type { SubmissionKind } from "@/lib/submission-schema";
import { createLimiter } from "@/lib/server/rate-limit";
import { appUrlFrom } from "@/lib/server/notify";

/** Branches the feature tests do not reach: rarely used actions, odd input, and failures halfway through a command. */

vi.mock("@/lib/fonts", () => ({ FONT_STACK: { inter: "Inter", poppins: "Poppins" }, URDU_BODY_STACK: "Naskh", URDU_HEADING_STACK: "Nastaliq" }));
vi.mock("@/lib/ai", async (orig) => ({ ...(await orig<typeof import("@/lib/ai")>()), callAgent: vi.fn() }));
const model = vi.mocked(callAgent);
const call = (name: string, args: unknown, id = name) => ({ id, name, args, rawArgs: JSON.stringify(args) });
const reply = (...toolCalls: ReturnType<typeof call>[]) => ({ toolCalls, text: null, model: "t", assistantMessage: { role: "assistant" as const, content: null } });

const about = { type: "about" as const, props: { title: "A", text: "B" } };
const EVERY_ACTION: AgentAction[] = [
  { op: "add_section", args: about },
  { op: "move_section", args: { sectionId: "sec_menu01", direction: "up" } },
  { op: "update_section_style", args: { sectionId: "sec_menu01", style: { padding: "sm" } } },
  { op: "update_list_item", args: { sectionId: "sec_menu01", listKey: "items", index: 0, value: { price: "Rs 1" } } },
  { op: "add_list_item", args: { sectionId: "sec_nav01", listKey: "links", value: { label: "X", href: "#x" } } },
  { op: "remove_list_item", args: { sectionId: "sec_menu01", listKey: "items", index: 1 } },
  { op: "set_theme", args: { primary: "#111111" } },
  { op: "rename_site", args: { name: "New" } },
  { op: "set_section_hidden", args: { sectionId: "sec_menu01", hidden: true } },
  { op: "set_section_hidden", args: { sectionId: "sec_menu01", hidden: false } },
  { op: "duplicate_section", args: { sectionId: "sec_menu01" } },
  { op: "move_section_to", args: { sectionId: "sec_menu01", index: 0 } },
  { op: "set_menu_ordering", args: { sectionId: "sec_menu01", orderable: true } },
  { op: "set_menu_ordering", args: { sectionId: "sec_menu01", orderable: false } },
  { op: "set_site_language", args: { language: "ur" } },
  { op: "set_site_language", args: { language: "en" } },
  { op: "create_site", args: { name: "Gym", theme: BLANK_THEME, sections: [about] } },
];

describe("the agent's plain-word summary", () => {
  it("covers every action", () => {
    expect(summarize(EVERY_ACTION, sampleSite).split("; ")).toEqual([
      "Added a about section", "Moved the menu section up", "Restyled the menu section", "Edited menu items #1",
      "Added an item to navbar links", "Removed menu items #2", "Changed theme primary", 'Renamed the site to "New"',
      "Hid the menu section", "Showed the menu section", "Duplicated the menu section", "Moved the menu section to position 1",
      "Turned on online ordering for the menu", "Turned off online ordering for the menu",
      "Switched the site language to Urdu", "Switched the site language to English", 'Created "Gym" with 1 sections',
    ]);
    expect(summarize([{ op: "ask_clarification", args: { question: "Which?", options: ["a", "b"] } }], sampleSite)).toBe("Asked: Which?");
    expect(summarize([{ op: "remove_section", args: { sectionId: "gone" } }], sampleSite)).toBe("Removed the section section");
  });

  it("history lines describe actions, errors and nothing", () => {
    for (const a of EVERY_ACTION) expect(historyResult({ actions: [a] })).toContain(a.op);
    expect(historyResult({ actions: [{ op: "undo" }] })).toBe("undo");
    expect(historyResult({ actions: [{ op: "ask_clarification", args: { question: "Q", options: ["a", "b"] } }] })).toBe('asked "Q"');
    expect(historyResult({ error: "x".repeat(100) })).toMatch(/^failed: x{80}…$/);
    expect(historyResult({})).toBe("no change");
  });

  it("long text and long lists are shortened for the model", () => {
    const menu = sampleSite.sections[2] as Extract<(typeof sampleSite)["sections"][number], { type: "menu" }>;
    const items = Array.from({ length: 15 }, () => ({ ...menu.props.items[0], description: "d".repeat(100) }));
    const json = JSON.stringify(compactSite({ ...sampleSite, sections: [{ ...menu, hidden: true, props: { ...menu.props, items } }] }));
    expect(json).toContain("…+3 more");
    expect(json).toContain(`${"d".repeat(80)}…`);
    expect(json).toContain('"hidden":true');
  });
});

describe("runAgent when things go wrong halfway", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    model.mockReset();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const multi = { command: "make it black and rename it", site: sampleSite, history: [] };
  const black = () => reply(call("set_theme", { primary: "#111111" }));

  it("text instead of tools: asks once more, then gives up", async () => {
    model.mockResolvedValue(reply());
    await expect(runAgent(multi)).rejects.toMatchObject({ details: ["The AI answered with text instead of edits"] });
    expect(model.mock.calls[1][0].messages.at(-1)!.content).toContain("calling one or more tools");
  });

  it("a call after a failed one is reported as not applied", async () => {
    model
      .mockResolvedValueOnce(reply(call("remove_section", { sectionId: "gone" }, "a"), call("set_theme", { primary: "#111111" }, "b")))
      .mockResolvedValueOnce(reply(call("set_theme", { primary: "#111111" }), call("undo", {}), call("rename_site", { name: "N" })));
    expect((await runAgent({ ...multi, command: "x" })).operations).toHaveLength(3);
    const tools = model.mock.calls[1][0].messages.filter((m) => m.role === "tool");
    expect(tools[1].content).toMatch(/NOT APPLIED/);
  });

  it("a follow-up that hits the rate limit waits once, then continues", async () => {
    vi.useFakeTimers();
    model.mockResolvedValueOnce(black()).mockRejectedValueOnce(new RateLimitError(2)).mockResolvedValueOnce(reply(call("rename_site", { name: "N" }), call("finish", {})));
    const pending = runAgent(multi);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await pending).operations.map((o) => o.op)).toEqual(["set_theme", "rename_site"]);
  });

  it("a follow-up that fails keeps the first edit", async () => {
    model.mockResolvedValueOnce(black()).mockRejectedValueOnce(new RateLimitError(null));
    expect((await runAgent(multi)).operations).toHaveLength(1);
  });
});

describe("size rules with other actions around", () => {
  it("tracks the site through a batch, and stops at an undo or an edit that does not fit", () => {
    const bigger = { direction: 1 as const, steps: 2 as const };
    const logo = (logoSize: string, sectionId = "sec_nav01"): AgentAction => ({ op: "update_section_props", args: { sectionId, props: { logoSize } } });
    const r = enforceSizeSteps([{ op: "set_theme", args: { primary: "#111111" } }, logo("lg"), logo("sm", "gone"), logo("sm")], sampleSite, bigger);
    expect(r.adjustments).toEqual(["navbar logoSize: lg → xl (one double step from md)"]);
    expect(enforceSizeSteps([{ op: "undo" }, logo("sm")], sampleSite, bigger).adjustments).toEqual([]);
  });
});

describe("theme and colours", () => {
  it("CSS variables for English and Urdu sites", () => {
    const theme = { ...BLANK_THEME, radius: "full" as const };
    expect(ThemeSchema.safeParse(BLANK_THEME).success).toBe(true);
    expect(themeToCssVars(theme)).toMatchObject({ "--site-font": "Inter", "--site-radius": "9999px", "--site-radius-card": "24px", "--site-primary-fg": "#ffffff" });
    expect(themeToCssVars(BLANK_THEME, "ur")).toMatchObject({ "--site-font": "Naskh", "--site-heading-font": "Nastaliq", "--site-radius-card": "10px" });
    expect(readableOn("#ff0")).toBe("#111111");
  });
});

describe("selection edge cases", () => {
  it("odd paths, fields that disappeared, and store selection", () => {
    const hero = sampleSite.sections[1];
    expect(fieldValue(hero, "a.b")).toBeUndefined();
    expect(fieldEditOperation("s", "a.b", "x")).toBeNull();
    expect(validSelection(sampleSite, { sectionId: hero.id, field: "gone" })).toEqual({ sectionId: hero.id });
    const s = useEditorStore;
    s.getState().setEditing({ sectionId: hero.id, field: "heading" });
    expect(s.getState().selection).toEqual({ sectionId: hero.id, field: "heading" });
    s.getState().applyOperations([{ op: "remove_section", args: { sectionId: hero.id } }]);
    expect(s.getState()).toMatchObject({ selection: null, editing: null });
    s.getState().select({ sectionId: "sec_nav01" });
    s.getState().setPendingCommand("x");
    s.getState().setThinking(true);
    s.getState().pushCommand({ command: "c", result: "r" });
    expect(s.getState()).toMatchObject({ pendingCommand: "x", thinking: true, recentCommands: [{ command: "c", result: "r" }] });
    expect(s.getState().applyOperations([])).toEqual({ ok: true });
  });

  it("text inputs: editable text, areas and selects", () => {
    const el = (tagName: string, extra = {}) => ({ tagName, ...extra }) as unknown as Element;
    expect(isTextInput(null)).toBe(false);
    expect(isTextInput(el("DIV", { isContentEditable: true }))).toBe(true);
    expect(isTextInput(el("TEXTAREA"))).toBe(true);
  });
});

describe("business contact and emails", () => {
  it("the contact phone is used when there is no WhatsApp section", () => {
    const contact = sampleSite.sections.find((s) => s.type === "contact")!;
    const withPhone = { ...sampleSite, sections: [{ ...contact, props: { ...contact.props, phone: "0300 1234567" } }] } as typeof sampleSite;
    expect(businessWhatsApp(withPhone)).toBe("923001234567");
    expect(businessWhatsApp({ ...sampleSite, sections: [] })).toBeNull();
  });

  it("order and booking emails show the details", () => {
    const mail = (kind: SubmissionKind, data: Record<string, unknown>) =>
      submissionEmail({ siteName: "Bakery", language: "en", kind, data, inboxUrl: "https://x/inbox", createdAt: 0 }).text;
    const order = mail("order", { name: "Ali", items: [{ name: "Cake", qty: 2, lineTotal: 900 }], total: 900, address: "Lahore", note: "Ring" });
    expect(order).toContain("2 × Cake = Rs 900");
    expect(order).toContain("Delivery to Lahore");
    expect(mail("order", { pickup: true })).toContain("Pickup");
    const booking = mail("booking", { service: "Cut", durationMin: 30, price: "Rs 800", date: "2026-12-25", time: "15:00", note: "Thanks" });
    expect(booking).toContain("Friday");
    expect(booking).toContain("Cut (30 min), Rs 800");
    expect(mail("booking", { service: "Cut", date: "soon", time: "15:00" })).toContain("Date: soon");
  });

  it("email links use the configured address, else the request's", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://bolsite.vercel.app/");
    expect(appUrlFrom("http://localhost:3000/a")).toBe("https://bolsite.vercel.app");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    expect(appUrlFrom("http://localhost:3000/a")).toBe("http://localhost:3000");
    vi.unstubAllEnvs();
  });
});

describe("rate limiter memory", () => {
  it("drops expired keys first, then the oldest, when it is full", () => {
    const allow = createLimiter({ limit: 1, windowMs: 100, maxKeys: 2 });
    allow("a", 0);
    allow("b", 50);
    allow("c", 120); // a has expired
    expect(allow("b", 120)).toBe(false);
    allow("d", 130); // full, nothing expired: b (oldest) goes
    expect(allow("b", 131)).toBe(true);
  });
});
