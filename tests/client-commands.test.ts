import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cartLines, MAX_QTY_PER_ITEM, useCart } from "@/lib/cart-store";
import { sampleSite } from "@/lib/sample-site";
import { useEditorStore } from "@/lib/store";
import { translate } from "@/lib/i18n";
import { sendCommand } from "@/lib/use-agent";
import { runCommand } from "@/lib/run-command";
import { useProjectStore } from "@/lib/use-project-sync";
import { usePipeline } from "@/lib/voice/pipeline";
import { transcribe } from "@/lib/voice/transcribe-client";
import { requestVoice, useVoiceBus } from "@/lib/voice/voice-bus";
import { MAX_AUDIO_BYTES } from "@/lib/voice/audio";
import { checkSlugRemote, publicUrl, publishRemote, unpublishRemote } from "@/lib/publish-client";

/** The browser side of a command and of publishing, with fetch faked: what the user sees for every kind of answer. */

vi.mock("sonner", () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/use-project-sync", async () => {
  const { create } = await import("zustand");
  const useProjectStore = create<Record<string, unknown>>((set) => ({ project: null, set }));
  return { useProjectStore, projectReady: async () => {} };
});

const fetchMock = vi.fn<typeof fetch>();
const store = useEditorStore;
const answer = (body: unknown, status = 200) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
const heading = (text: string) => ({ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: text } } });
const h1 = () => (store.getState().site.sections[1].props as { heading: string }).heading;
const last = () => store.getState().log.at(-1);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  store.setState({ log: [], thinking: false });
  store.getState().resetSite(sampleSite);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("sendCommand", () => {
  it("applies the edits as one undo step and remembers the command", async () => {
    answer({ operations: [heading("Fresh"), { op: "set_theme", args: { primary: "#111111" } }], message: "Done", meta: { ms: 900, rounds: 1 } });
    expect(await sendCommand("  make it fresh ")).toBe("applied");
    expect(h1()).toBe("Fresh");
    expect(store.getState().past).toHaveLength(1);
    expect(last()).toMatchObject({ text: "make it fresh", status: "ok", detail: "Done · 0.9 s" });
    expect(store.getState().recentCommands).toHaveLength(1);
    expect(store.getState().thinking).toBe(false);
  });

  it("undo steps back, and says so when there is nothing to undo", async () => {
    answer({ operations: [heading("A")], message: "ok" });
    await sendCommand("a");
    answer({ operations: [{ op: "undo" }], message: "Undid" });
    expect(await sendCommand("undo")).toBe("applied");
    expect(h1()).toBe("Baked fresh every morning, with love");
    answer({ operations: [{ op: "undo" }], message: "Undid" });
    expect(await sendCommand("undo")).toBe("error");
    expect(last()!.detail).toBe("Nothing to undo.");
  });

  it("shows a question with its options", async () => {
    answer({ operations: [], message: "?", clarification: { question: "Which?", options: ["A", "B"] } });
    expect(await sendCommand("change it")).toBe("question");
    expect(last()).toMatchObject({ status: "question", detail: "Which?", options: ["A", "B"] });
  });

  it("never changes the site on errors: bad edits, no edits, server errors, rate limits, offline", async () => {
    answer({ operations: [{ op: "remove_section", args: { sectionId: "gone" } }], message: "x" });
    expect(await sendCommand("x")).toBe("error");
    answer({ operations: [], message: "x" });
    expect(await sendCommand("x")).toBe("error");
    answer({ error: "boom" }, 500);
    expect(await sendCommand("x")).toBe("error");
    answer({ error: `AI ${"x".repeat(200)}` }, 502);
    expect(await sendCommand("x")).toBe("error");
    answer({ error: "busy" }, 429);
    expect(await sendCommand("x")).toBe("error");
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    expect(await sendCommand("x")).toBe("error");
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    expect(await sendCommand("x")).toBe("error");
    expect(store.getState().site).toBe(sampleSite);
    expect(store.getState().past).toHaveLength(0);
  });

  it("skips empty commands and commands sent while busy", async () => {
    expect(await sendCommand("  ")).toBe("skipped");
    store.setState({ thinking: true });
    expect(await sendCommand("x")).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("runCommand (typed, spoken and clicked commands)", () => {
  it("times typed and spoken commands", async () => {
    usePipeline.setState({ runs: [] });
    answer({ operations: [heading("Typed")], message: "ok" });
    expect(await runCommand("typed")).toBe("applied");
    usePipeline.getState().begin("whisper", "listening");
    answer({ error: "boom" }, 500);
    expect(await runCommand("spoken", { spoken: true })).toBe("error");
    expect(usePipeline.getState().runs.map((r) => [r.source, r.ok])).toEqual([["typed", true], ["whisper", false]]);
    expect(store.getState().pendingCommand).toBeNull();
  });

  it("an empty spoken command cancels the run", async () => {
    usePipeline.getState().begin("browser", "listening");
    expect(await runCommand(" ", { spoken: true })).toBe("skipped");
    expect(usePipeline.getState().stage).toBe("idle");
    expect(await runCommand("")).toBe("skipped");
  });
});

describe("transcribe (upload from the browser)", () => {
  it("returns trimmed text, and readable errors", async () => {
    answer({ text: " logo bara karo ", language: "urdu", ms: 400 });
    expect(await transcribe(new Blob(["x"]), "ur")).toEqual({ text: "logo bara karo", language: "urdu", ms: 400 });
    answer({});
    expect(await transcribe(new Blob(["x"]), undefined)).toEqual({ text: "", language: null, ms: 0 });
    answer({ error: "busy" }, 429);
    await expect(transcribe(new Blob(["x"]), undefined)).rejects.toMatchObject({ status: 429, message: "busy" });
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 500 }));
    await expect(transcribe(new Blob(["x"]), undefined)).rejects.toThrow("Transcription failed (500)");
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await expect(transcribe(new Blob(["x"]), undefined)).rejects.toMatchObject({ status: 0 });
    await expect(transcribe(new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)]), undefined)).rejects.toMatchObject({ status: 413 });
  });

  it("voice requests always trigger, even twice in a row", () => {
    requestVoice("start");
    const n = useVoiceBus.getState().request!.n;
    requestVoice("start");
    expect(useVoiceBus.getState().request).toEqual({ action: "start", n: n + 1 });
    useVoiceBus.getState().setListening(true);
    expect(useVoiceBus.getState().listening).toBe(true);
  });
});

describe("publishing from the browser", () => {
  const publish = { slug: "bakery", published: true, publishedAt: 1, publishedSite: sampleSite };
  const open = (id: string) => useProjectStore.setState({ project: { id, publish: undefined } as never });
  const current = () => useProjectStore.getState().project!.publish;

  it("publish and unpublish update the open project only", async () => {
    open("p1");
    answer({ publish });
    expect(await publishRemote("p1", "bakery")).toEqual({ ok: true });
    expect(current()).toEqual(publish);
    answer({ slug: "bakery" });
    expect(await unpublishRemote("p1")).toEqual({ ok: true });
    expect(current()).toMatchObject({ slug: "bakery", published: false });
    answer({ publish });
    await publishRemote("another", "bakery");
    expect(current()).toMatchObject({ published: false });
  });

  it("reports refusals and network errors", async () => {
    answer({ error: "Taken", reason: "taken" }, 409);
    expect(await publishRemote("p1", "x")).toEqual({ ok: false, message: "Taken", reason: "taken" });
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await publishRemote("p1", "x")).toMatchObject({ ok: false, message: "HTTP 500" });
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await unpublishRemote("p1")).toEqual({ ok: false, message: "HTTP 500" });
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await publishRemote("p1", "x")).toEqual({ ok: false, message: "Network error" });
    expect(await unpublishRemote("p1")).toEqual({ ok: false, message: "Network error" });
    expect(await checkSlugRemote("x", "p1")).toBeNull();
  });

  it("checks an address and builds the public link", async () => {
    answer({ available: true });
    expect(await checkSlugRemote("my shop", "p1")).toEqual({ available: true });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/slugs/my%20shop?project=p1");
    answer({}, 401);
    expect(await checkSlugRemote("x", "p1")).toBeNull();
    vi.stubGlobal("window", { location: { origin: "https://bolsite.vercel.app" } });
    expect(publicUrl("bakery")).toBe("https://bolsite.vercel.app/s/bakery");
  });
});

describe("cart", () => {
  it("adds, changes, caps, removes and clears per menu", () => {
    const cart = () => cartLines(useCart.getState().carts.m1);
    const { add, change, clear, setOpen } = useCart.getState();
    add("m1", 2);
    add("m1", 0);
    add("m1", 2);
    expect(cart()).toEqual([{ index: 0, qty: 1 }, { index: 2, qty: 2 }]);
    change("m1", 2, 999);
    expect(cart()[1].qty).toBe(MAX_QTY_PER_ITEM);
    change("m1", 0, -1);
    expect(cart()).toHaveLength(1);
    change("m1", 5, 1);
    clear("m1");
    expect(cart()).toEqual([]);
    expect(cartLines(undefined)).toEqual([]);
    setOpen("m1");
    expect(useCart.getState().open).toBe("m1");
  });
});

describe("editor words", () => {
  it("English and Urdu", () => {
    expect(translate("undo", undefined, "en")).toBe("Undo");
    expect(translate("day", { unused: 1 }, "ur")).toBe("دن");
  });
});
