import type { SupabaseClient } from "@supabase/supabase-js";
import type { SubmissionKind } from "@/lib/submission-schema";

/**
 * The owner's Inbox: submissions across all their projects. Reads/updates/deletes run with the owner's
 * session (RLS: only submissions of their own projects; only `status` is updatable). Pure helpers below
 * (filtering, counting, status changes) are unit-tested.
 */

export const SUBMISSION_STATUSES = ["new", "read", "done", "spam", "confirmed", "cancelled"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export type InboxItem = {
  id: string;
  projectId: string;
  projectName: string;
  kind: SubmissionKind;
  status: SubmissionStatus;
  data: Record<string, unknown>;
  createdAt: number;
};

/** "inbox" = everything except spam (the default view); "all" includes spam. */
export type StatusFilter = "inbox" | "all" | SubmissionStatus;
export type InboxFilter = { project: string; kind: "all" | SubmissionKind; status: StatusFilter; q: string };
export const DEFAULT_FILTER: InboxFilter = { project: "all", kind: "all", status: "inbox", q: "" };

/** Newest first; enough for a small business. Older items stay in the database. */
export const INBOX_LIMIT = 500;

type Db = Pick<SupabaseClient, "from">;
type Row = { id: string; project_id: string; kind: string; status: string; data: unknown; created_at: string; projects?: { name?: string } | { name?: string }[] | null };

export function rowToItem(row: Row): InboxItem {
  const project = Array.isArray(row.projects) ? row.projects[0] : row.projects;
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: project?.name ?? "Untitled site",
    kind: (["contact", "order", "booking"].includes(row.kind) ? row.kind : "contact") as SubmissionKind,
    status: (SUBMISSION_STATUSES as readonly string[]).includes(row.status) ? (row.status as SubmissionStatus) : "new",
    data: row.data && typeof row.data === "object" && !Array.isArray(row.data) ? (row.data as Record<string, unknown>) : {},
    createdAt: Date.parse(row.created_at),
  };
}

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/** Who sent it, for the list and the detail panel. */
export function senderOf(item: InboxItem) {
  const d = item.data;
  return { name: text(d.name).trim() || "—", email: text(d.email).trim(), phone: text(d.phone).trim(), message: text(d.message).trim() };
}

/** One line for the list: the message, or "2 × Cake, 1 × Tea · Rs 1,350", or "Haircut · 2026-12-24 10:30". */
export function previewOf(item: InboxItem, money: (amount: number, currency: string) => string): string {
  const o = orderOf(item);
  if (o) return `${o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")} · ${money(o.total, o.currency)}`;
  const b = bookingOf(item);
  if (b) return `${b.service} · ${b.date} ${b.time}`;
  const s = senderOf(item);
  return s.message || s.email || s.phone;
}

export type OrderView = { items: { name: string; qty: number; lineTotal: number }[]; total: number; currency: string; pickup: boolean; address: string; note: string };
export type BookingView = { service: string; durationMin: number; price: string; date: string; time: string; note: string };

export function orderOf(item: InboxItem): OrderView | null {
  if (item.kind !== "order") return null;
  const d = item.data;
  const items = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
  return {
    items: items.map((i) => ({ name: text(i.name), qty: Number(i.qty) || 0, lineTotal: Number(i.lineTotal) || 0 })),
    total: Number(d.total) || 0,
    currency: text(d.currency) || "Rs",
    pickup: d.pickup === true,
    address: text(d.address),
    note: text(d.note),
  };
}

export function bookingOf(item: InboxItem): BookingView | null {
  if (item.kind !== "booking") return null;
  const d = item.data;
  return { service: text(d.service), durationMin: Number(d.durationMin) || 0, price: text(d.price), date: text(d.date), time: text(d.time), note: text(d.note) };
}

/** Bookings grouped by the booked day ("YYYY-MM-DD"), days and times in order. */
export function bookingDays(items: InboxItem[]): { date: string; items: InboxItem[] }[] {
  const byDay = new Map<string, InboxItem[]>();
  for (const i of items) {
    const b = bookingOf(i);
    if (!b) continue;
    byDay.set(b.date, [...(byDay.get(b.date) ?? []), i]);
  }
  return [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, items: list.sort((x, y) => (bookingOf(x)?.time ?? "").localeCompare(bookingOf(y)?.time ?? "")) }));
}

/** The WhatsApp message to the customer after the owner confirms or cancels a booking (or confirms an order). */
export function customerMessage(item: InboxItem, status: "confirmed" | "cancelled"): string {
  const name = senderOf(item).name;
  const b = bookingOf(item);
  if (b) {
    return status === "confirmed"
      ? `Hi ${name}, your booking for ${b.service} on ${b.date} at ${b.time} with ${item.projectName} is confirmed. See you then!`
      : `Hi ${name}, sorry, we have to cancel your booking for ${b.service} on ${b.date} at ${b.time} with ${item.projectName}. Please book another time.`;
  }
  return status === "confirmed" ? `Hi ${name}, your order from ${item.projectName} is confirmed. Thank you!` : `Hi ${name}, sorry, we cannot take your order from ${item.projectName} right now.`;
}

function haystack(item: InboxItem): string {
  return [item.projectName, JSON.stringify(item.data)].join(" ").toLowerCase();
}

export function matchesStatus(status: SubmissionStatus, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "inbox") return status !== "spam";
  return status === filter;
}

export function filterItems(items: InboxItem[], f: InboxFilter): InboxItem[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return items
    .filter((i) => (f.project === "all" || i.projectId === f.project) && (f.kind === "all" || i.kind === f.kind) && matchesStatus(i.status, f.status))
    .filter((i) => words.length === 0 || words.every((w) => haystack(i).includes(w)))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export const unreadCount = (items: InboxItem[]) => items.filter((i) => i.status === "new").length;

export const applyStatus = (items: InboxItem[], id: string, status: SubmissionStatus) => items.map((i) => (i.id === id ? { ...i, status } : i));

export const removeItem = (items: InboxItem[], id: string) => items.filter((i) => i.id !== id);

/**
 * A change made in this tab that the server may not show yet (a reload can start before the write lands).
 * Kept on top of fetched data until the server agrees or `until` passes.
 */
export type LocalChange = { status?: SubmissionStatus; deleted?: boolean; until: number };
export const LOCAL_CHANGE_MS = 10_000;

/** Fetched list + pending local changes → what to show, and the changes still pending (mutates nothing). */
export function mergeFetched(fetched: InboxItem[], pending: Map<string, LocalChange>, now: number): { items: InboxItem[]; pending: Map<string, LocalChange> } {
  const still = new Map<string, LocalChange>();
  const items: InboxItem[] = [];
  const present = new Set(fetched.map((i) => i.id));
  for (const item of fetched) {
    const change = pending.get(item.id);
    if (!change || change.until <= now) {
      items.push(item);
      continue;
    }
    if (change.deleted) {
      still.set(item.id, change); // server still has it: keep hiding
      continue;
    }
    if (change.status && change.status !== item.status) {
      still.set(item.id, change);
      items.push({ ...item, status: change.status });
    } else items.push(item); // server caught up
  }
  // Deleted items the server no longer returns are done; nothing else to keep.
  for (const [id, change] of pending) if (!present.has(id) && !change.deleted && change.until > now) still.set(id, change);
  return { items, pending: still };
}

/** Projects that appear in the list (for the project filter), by name. */
export function projectsIn(items: InboxItem[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const i of items) if (!seen.has(i.projectId)) seen.set(i.projectId, i.projectName);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

// ---- Supabase (owner session) ----

export async function fetchInbox(db: Db): Promise<InboxItem[]> {
  const { data, error } = await db
    .from("submissions")
    .select("id, project_id, kind, status, data, created_at, projects(name)")
    .order("created_at", { ascending: false })
    .limit(INBOX_LIMIT);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(rowToItem);
}

export async function fetchUnreadCount(db: Db): Promise<number> {
  const { count, error } = await db.from("submissions").select("id", { count: "exact", head: true }).eq("status", "new");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Returns false when nothing changed (not found / not yours). */
export async function setSubmissionStatus(db: Db, id: string, status: SubmissionStatus): Promise<boolean> {
  if (!(SUBMISSION_STATUSES as readonly string[]).includes(status)) throw new Error(`Unknown status ${status}`);
  const { data, error } = await db.from("submissions").update({ status }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

export async function deleteSubmission(db: Db, id: string): Promise<boolean> {
  const { data, error } = await db.from("submissions").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

export type NotifySetting = { id: string; name: string; notifyEmail: boolean; published: boolean };

export async function fetchNotifySettings(db: Db): Promise<NotifySetting[]> {
  const { data, error } = await db.from("projects").select("id, name, notify_email, published").order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; name: string; notify_email?: boolean; published?: boolean }[]).map((r) => ({
    id: r.id,
    name: r.name,
    notifyEmail: r.notify_email !== false,
    published: r.published === true,
  }));
}

export async function setNotifyEmail(db: Db, projectId: string, on: boolean): Promise<boolean> {
  const { data, error } = await db.from("projects").update({ notify_email: on }).eq("id", projectId).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}
