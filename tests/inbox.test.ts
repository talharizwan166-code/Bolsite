import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTER,
  applyStatus,
  bookingDays,
  customerMessage,
  orderOf,
  previewOf,
  deleteSubmission,
  fetchInbox,
  fetchUnreadCount,
  filterItems,
  mergeFetched,
  projectsIn,
  removeItem,
  rowToItem,
  setNotifyEmail,
  setSubmissionStatus,
  unreadCount,
  type InboxItem,
} from "@/lib/inbox";
import { normalizePhone, waLink } from "@/lib/phone";
import { createFakeDb, type FakeClient } from "./helpers/fake-supabase";

type Db = Parameters<typeof fetchInbox>[0];
const asDb = (c: FakeClient) => c as unknown as Db;

const item = (over: Partial<InboxItem>): InboxItem => ({
  id: crypto.randomUUID(),
  projectId: "p-bakery",
  projectName: "Sugar & Crumb",
  kind: "contact",
  status: "new",
  data: { name: "Ayesha", email: "ayesha@example.com", message: "Eggless cakes?" },
  createdAt: Date.UTC(2026, 11, 20),
  ...over,
});

const items = [
  item({ id: "a", createdAt: 1000 }),
  item({ id: "b", createdAt: 3000, status: "read", data: { name: "Bilal", phone: "0300 1234567", message: "Order for Friday" } }),
  item({ id: "c", createdAt: 2000, status: "spam", data: { name: "Bot", message: "cheap pills" } }),
  item({ id: "d", createdAt: 4000, projectId: "p-salon", projectName: "Glow Salon", status: "done", data: { name: "Sana", message: "Bridal makeup price?" } }),
  item({ id: "e", createdAt: 5000, projectId: "p-salon", projectName: "Glow Salon", kind: "booking", data: { name: "Hina", message: "" } }),
];
const ids = (list: InboxItem[]) => list.map((i) => i.id);

describe("inbox filters", () => {
  it("default view: newest first, spam hidden", () => {
    expect(ids(filterItems(items, DEFAULT_FILTER))).toEqual(["e", "d", "b", "a"]);
  });
  it("by project, kind and status", () => {
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, project: "p-salon" }))).toEqual(["e", "d"]);
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, kind: "booking" }))).toEqual(["e"]);
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, status: "spam" }))).toEqual(["c"]);
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, status: "new" }))).toEqual(["e", "a"]);
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, status: "all" }))).toEqual(["e", "d", "b", "c", "a"]);
  });
  it("search matches name, phone, text and site name, case-insensitively, all words", () => {
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, q: "BILAL" }))).toEqual(["b"]);
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, q: "1234567" }))).toEqual(["b"]);
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, q: "glow bridal" }))).toEqual(["d"]);
    expect(ids(filterItems(items, { ...DEFAULT_FILTER, q: "nothing-like-this" }))).toEqual([]);
  });
  it("counts unread and lists projects", () => {
    expect(unreadCount(items)).toBe(2);
    expect(projectsIn(items)).toEqual([
      { id: "p-salon", name: "Glow Salon" },
      { id: "p-bakery", name: "Sugar & Crumb" },
    ]);
  });
});

describe("status changes (pure)", () => {
  it("applyStatus changes one item and nothing else, without mutating", () => {
    const next = applyStatus(items, "a", "done");
    expect(next.find((i) => i.id === "a")?.status).toBe("done");
    expect(items.find((i) => i.id === "a")?.status).toBe("new");
    expect(unreadCount(next)).toBe(1);
    expect(ids(removeItem(next, "a"))).not.toContain("a");
  });
});

describe("mergeFetched (a reload must not undo a change made in this tab)", () => {
  const now = 50_000;
  it("keeps a local status until the server shows it, then forgets it", () => {
    const pending = new Map([["a", { status: "done" as const, until: now + 5000 }]]);
    const stale = mergeFetched(items, pending, now);
    expect(stale.items.find((i) => i.id === "a")?.status).toBe("done");
    expect(stale.pending.has("a")).toBe(true);
    const fresh = mergeFetched(applyStatus(items, "a", "done"), stale.pending, now);
    expect(fresh.pending.size).toBe(0);
  });
  it("keeps hiding a deleted item while the server still returns it", () => {
    const pending = new Map([["b", { deleted: true, until: now + 5000 }]]);
    const r = mergeFetched(items, pending, now);
    expect(ids(r.items)).not.toContain("b");
    expect(mergeFetched(removeItem(items, "b"), r.pending, now).pending.size).toBe(0);
  });
  it("gives up after the time limit (the server wins)", () => {
    const pending = new Map([["a", { status: "done" as const, until: now - 1 }]]);
    const r = mergeFetched(items, pending, now);
    expect(r.items.find((i) => i.id === "a")?.status).toBe("new");
    expect(r.pending.size).toBe(0);
  });
});

describe("inbox against Supabase (fake, owner session)", () => {
  const OWNER = "owner-a";
  const OTHER = "owner-b";
  const make = () =>
    createFakeDb({
      submissions: [
        // owner_id stands in for the RLS join to projects.owner_id
        { id: "s1", owner_id: OWNER, project_id: "p1", kind: "contact", status: "new", data: { name: "Ali" }, created_at: "2026-12-20T10:00:00Z", projects: { name: "Cafe" } },
        { id: "s2", owner_id: OWNER, project_id: "p1", kind: "contact", status: "read", data: { name: "Sara" }, created_at: "2026-12-21T10:00:00Z", projects: { name: "Cafe" } },
        { id: "s3", owner_id: OTHER, project_id: "p9", kind: "contact", status: "new", data: { name: "Other" }, created_at: "2026-12-22T10:00:00Z" },
      ],
      projects: [{ id: "p1", owner_id: OWNER, name: "Cafe", notify_email: true }],
    });

  it("lists only the owner's submissions, newest first, and counts unread", async () => {
    const fake = make();
    const list = await fetchInbox(asDb(fake.as(OWNER)));
    expect(ids(list)).toEqual(["s2", "s1"]);
    expect(list[0].projectName).toBe("Cafe");
    expect(await fetchUnreadCount(asDb(fake.as(OWNER)))).toBe(1);
  });

  it("changes status and deletes only the owner's own items", async () => {
    const fake = make();
    expect(await setSubmissionStatus(asDb(fake.as(OWNER)), "s1", "done")).toBe(true);
    expect(fake.data.submissions.find((r) => r.id === "s1")?.status).toBe("done");
    expect(await setSubmissionStatus(asDb(fake.as(OWNER)), "s3", "spam")).toBe(false); // not theirs
    expect(fake.data.submissions.find((r) => r.id === "s3")?.status).toBe("new");
    expect(await deleteSubmission(asDb(fake.as(OTHER)), "s2")).toBe(false);
    expect(await deleteSubmission(asDb(fake.as(OWNER)), "s2")).toBe(true);
    expect(ids(await fetchInbox(asDb(fake.as(OWNER))))).toEqual(["s1"]);
    await expect(setSubmissionStatus(asDb(fake.as(OWNER)), "s1", "archived" as never)).rejects.toThrow(/Unknown status/);
  });

  it("turns email notifications off per project", async () => {
    const fake = make();
    expect(await setNotifyEmail(asDb(fake.as(OWNER)), "p1", false)).toBe(true);
    expect(fake.data.projects[0].notify_email).toBe(false);
    expect(await setNotifyEmail(asDb(fake.as(OTHER)), "p1", true)).toBe(false);
  });

  it("rowToItem tolerates odd rows", () => {
    const i = rowToItem({ id: "x", project_id: "p", kind: "weird", status: "??", data: null, created_at: "2026-12-22T00:00:00Z", projects: [{ name: "Shop" }] });
    expect(i).toMatchObject({ kind: "contact", status: "new", data: {}, projectName: "Shop" });
  });
});

describe("WhatsApp links", () => {
  it("normalises Pakistani and international numbers", () => {
    expect(normalizePhone("0300 1234567")).toBe("923001234567");
    expect(normalizePhone("+92 300-1234567")).toBe("923001234567");
    expect(normalizePhone("0092 300 1234567")).toBe("923001234567");
    expect(normalizePhone("+44 20 7946 0958")).toBe("442079460958");
    expect(normalizePhone("call me")).toBeNull();
    expect(normalizePhone("123")).toBeNull();
  });
  it("builds wa.me links with an encoded message", () => {
    expect(waLink("0300 1234567", "Hi Ali, thanks!")).toBe("https://wa.me/923001234567?text=Hi%20Ali%2C%20thanks!");
    expect(waLink("", "x")).toBeNull();
  });
});

describe("orders and bookings in the Inbox (Prompt 12.1)", () => {
  const money = (n: number, c: string) => `${c} ${n}`;
  const order = item({ id: "o1", kind: "order", data: { name: "Ali", phone: "0300 1112223", pickup: false, address: "DHA", currency: "Rs", total: 1500, items: [{ name: "Cake", qty: 1, lineTotal: 1200 }, { name: "Chai", qty: 2, lineTotal: 300 }] } });
  const b1 = item({ id: "b1", kind: "booking", projectName: "Glow Salon", data: { name: "Hina", phone: "0300 1234567", service: "Haircut", durationMin: 30, date: "2026-12-26", time: "15:00" } });
  const b2 = item({ id: "b2", kind: "booking", data: { name: "Sana", service: "Colour", date: "2026-12-24", time: "11:00" } });
  const b3 = item({ id: "b3", kind: "booking", data: { name: "Zara", service: "Haircut", date: "2026-12-24", time: "10:00" } });

  it("list previews", () => {
    expect(previewOf(order, money)).toBe("1 × Cake, 2 × Chai · Rs 1500");
    expect(previewOf(b1, money)).toBe("Haircut · 2026-12-26 15:00");
    expect(orderOf(order)).toMatchObject({ total: 1500, pickup: false, address: "DHA" });
  });

  it("bookings as a day list: by day, then time", () => {
    expect(bookingDays([b1, b2, b3, order]).map((d) => [d.date, ids(d.items)])).toEqual([
      ["2026-12-24", ["b3", "b2"]],
      ["2026-12-26", ["b1"]],
    ]);
  });

  it("confirm / cancel messages for the customer's WhatsApp", () => {
    expect(customerMessage(b1, "confirmed")).toBe("Hi Hina, your booking for Haircut on 2026-12-26 at 15:00 with Glow Salon is confirmed. See you then!");
    expect(customerMessage(b1, "cancelled")).toContain("cancel your booking for Haircut on 2026-12-26 at 15:00");
    expect(waLink("0300 1234567", customerMessage(b1, "confirmed"))).toMatch(/^https:\/\/wa\.me\/923001234567\?text=Hi%20Hina/);
  });

  it("booking statuses filter like any other", () => {
    const list = [applyStatus([b1], "b1", "confirmed")[0], b2];
    expect(ids(filterItems(list, { ...DEFAULT_FILTER, status: "confirmed" }))).toEqual(["b1"]);
  });
});
