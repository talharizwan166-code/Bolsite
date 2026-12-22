import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSystemPrompt, checkToolCalls, compactSite, runAgent, summarize } from "@/lib/agent";
import { fillPrompt } from "@/lib/agent-prompt";
import { RateLimitError, callAgent } from "@/lib/ai";
import { OPERATION_NAMES } from "@/lib/operations";
import { sampleSite } from "@/lib/sample-site";
import { TOOLS, parseToolCall, propsSignature } from "@/lib/tools";

const call = (name: string, args: unknown, id = name) => ({ id, name, args, rawArgs: JSON.stringify(args) });

describe("tools", () => {
  it("has one tool per operation plus undo and ask_clarification, with clean JSON-schema parameters", () => {
    expect(TOOLS.map((t) => t.function.name).sort()).toEqual([...OPERATION_NAMES, "undo", "ask_clarification"].sort());
    for (const t of TOOLS) {
      expect(t.function.parameters.type).toBe("object");
      expect(JSON.stringify(t.function.parameters)).not.toContain("$schema");
      expect(t.function.description.length).toBeGreaterThan(10);
    }
  });

  it("describes section props from the Zod schemas", () => {
    expect(propsSignature("hero")).toBe(
      "hero { heading, subheading, buttonText?, imageUrl?, headingSize: md|lg|xl|2xl }",
    );
    expect(propsSignature("menu")).toContain("items: [{ name, description, price, orderable?: boolean }]");
  });

  it("validates tool calls with Zod", () => {
    expect(parseToolCall(call("undo", {}))).toEqual({ ok: true, action: { op: "undo" } });
    expect(parseToolCall(call("set_theme", { primary: "#123456" }))).toMatchObject({ ok: true });
    expect(parseToolCall(call("set_theme", { primary: "blue" }))).toMatchObject({ ok: false });
    expect(parseToolCall(call("drop_database", {}))).toMatchObject({ ok: false });
    expect(parseToolCall({ id: "x", name: "set_theme", args: undefined })).toMatchObject({ ok: false });
    expect(parseToolCall(call("ask_clarification", { question: "Which colour?", options: ["Header", "Buttons"] }))).toMatchObject({
      ok: true,
      action: { op: "ask_clarification" },
    });
    expect(parseToolCall(call("ask_clarification", { question: "Which?", options: ["only one"] }))).toMatchObject({ ok: false });
  });
});

describe("checkToolCalls (Zod + dry run)", () => {
  it("accepts a valid batch", () => {
    const r = checkToolCalls(
      [call("update_section_props", { sectionId: "sec_hero01", props: { heading: "Fresh Bakes" } }), call("set_theme", { primary: "#1E3A8A" })],
      sampleSite,
    );
    expect(r.errors).toEqual([]);
    expect(r.actions).toHaveLength(2);
  });

  it("rejects an invented section id via the dry run", () => {
    const r = checkToolCalls([call("remove_section", { sectionId: "sec_nope" })], sampleSite);
    expect(r.errors[0]).toContain('No section with id "sec_nope"');
    expect(r.results.get("remove_section")).toMatch(/^ERROR/);
  });

  it("rejects props that do not match the section type", () => {
    const r = checkToolCalls([call("update_section_props", { sectionId: "sec_hero01", props: { logoText: "x" } })], sampleSite);
    expect(r.errors[0]).toContain("Unknown prop");
  });
});

describe("prompt + summary", () => {
  it("fills every template variable", () => {
    const p = buildSystemPrompt({ command: "x", site: sampleSite, history: ["a"] });
    expect(p).not.toMatch(/\{\{\w+\}\}/);
    expect(p).toContain("## Size and style rules");
    expect(p).toContain("sec_hero01");
    expect(fillPrompt("{{siteLanguage}} {{other}}", { siteLanguage: "Urdu", siteJson: "", selection: "", lastEditedSectionId: "", history: "" })).toBe("Urdu {{other}}");
  });

  it("compacts the site: image urls hidden, ids and types kept", () => {
    const json = JSON.stringify(compactSite(sampleSite));
    expect(json).not.toContain("picsum.photos");
    expect(json).toContain('"type":"menu"');
  });

  it("summarizes actions in plain words", () => {
    expect(
      summarize(
        [
          { op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Fresh Bakes" } } },
          { op: "remove_section", args: { sectionId: "sec_testi01" } },
          { op: "undo" },
        ],
        sampleSite,
      ),
    ).toBe("Updated hero heading; Removed the testimonials section; Undid the last change");
  });
});

vi.mock("@/lib/ai", async (orig) => ({ ...(await orig<typeof import("@/lib/ai")>()), callAgent: vi.fn() }));
const mockedCall = vi.mocked(callAgent);
const reply = (calls: ReturnType<typeof call>[]) => ({
  toolCalls: calls,
  text: null,
  model: "test",
  assistantMessage: { role: "assistant" as const, content: null },
});

describe("runAgent", () => {
  afterEach(() => mockedCall.mockReset());
  const req = { command: "make the heading say Fresh Bakes", site: sampleSite, history: [] };

  it("returns validated operations and a summary", async () => {
    mockedCall.mockResolvedValueOnce(reply([call("update_section_props", { sectionId: "sec_hero01", props: { heading: "Fresh Bakes" } })]));
    const res = await runAgent(req);
    expect(res.operations).toEqual([{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Fresh Bakes" } } }]);
    expect(res.message).toBe("Updated hero heading");
    expect(res.meta.rounds).toBe(1);
  });

  it("gives the model one repair round, sending the errors back", async () => {
    mockedCall
      .mockResolvedValueOnce(reply([call("remove_section", { sectionId: "sec_testimonials" }, "c1")]))
      .mockResolvedValueOnce(reply([call("remove_section", { sectionId: "sec_testi01" }, "c2")]));
    const res = await runAgent(req);
    expect(res.meta.rounds).toBe(2);
    const second = mockedCall.mock.calls[1][0].messages;
    expect(second.find((m) => m.role === "tool")).toMatchObject({ tool_call_id: "c1", content: expect.stringMatching(/^ERROR/) });
  });

  it("rejects the whole command if the repair also fails (nothing returned)", async () => {
    mockedCall.mockResolvedValue(reply([call("set_theme", { primary: "blue" })]));
    await expect(runAgent(req)).rejects.toMatchObject({ name: "AgentRejectedError" });
  });

  it("returns a question instead of edits when the model asks for clarification", async () => {
    mockedCall.mockResolvedValueOnce(
      reply([
        call("set_theme", { primary: "#123456" }),
        call("ask_clarification", { question: "Which colour should change?", options: ["Header", "Buttons", "Background"] }),
      ]),
    );
    const res = await runAgent(req);
    expect(res.operations).toEqual([]);
    expect(res.clarification).toEqual({ question: "Which colour should change?", options: ["Header", "Buttons", "Background"] });
    expect(res.message).toBe("Which colour should change?");
  });

  it("passes rate-limit errors through", async () => {
    mockedCall.mockRejectedValueOnce(new RateLimitError(7));
    await expect(runAgent(req)).rejects.toBeInstanceOf(RateLimitError);
  });
});

describe("site language in the prompt", () => {
  it("tells the model to write Urdu script for an Urdu site", () => {
    const p = buildSystemPrompt({ command: "x", site: { ...sampleSite, language: "ur" }, history: [] });
    expect(p).toContain("Site language: Urdu (write all website text in Urdu script");
    expect(buildSystemPrompt({ command: "x", site: sampleSite, history: [] })).toContain("Site language: English");
  });
});

describe("selection in the prompt", () => {
  it("describes the selected field and its current text", () => {
    const p = buildSystemPrompt({ command: "isko bara karo", site: sampleSite, selection: { sectionId: "sec_hero01", field: "heading" }, history: [] });
    expect(p).toContain('Selected element: {"sectionId":"sec_hero01","type":"hero","field":"heading","value":"Baked fresh every morning, with love"}');
  });
});
