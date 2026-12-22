import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BOOKING_DAYS_AHEAD, freeSlots, generateSlots, isBookableDate, type TakenSlot } from "@/lib/booking";
import { priceOrder } from "@/lib/order";
import { SiteSchema as SiteSchemaZod } from "@/lib/schema";
import {
  HONEYPOT_FIELD,
  MIN_FILL_MS,
  SCHEMAS,
  STARTED_FIELD,
  type BookingRequest,
  type OrderRequest,
  type SubmissionError,
  type SubmissionKind,
} from "@/lib/submission-schema";
import { checkSlug } from "@/lib/slug";
import type { Section, SiteSchema } from "@/types/site";

/**
 * Accepting a submission from a published site (service role, called only by the public API route).
 * Order of checks: site published → spam (honeypot, too fast) → validation → rate limits → order priced from the
 * published menu / booking slot still free → insert.
 * Rate limits count the submissions table itself, so they hold across serverless instances with no extra store.
 */

export const LIMIT_PER_IP = 5; // per IP (all sites) ...
export const LIMIT_PER_IP_WINDOW_MS = 10 * 60_000; // ... per 10 minutes
export const LIMIT_PER_SITE = 100; // per site ...
export const LIMIT_PER_SITE_WINDOW_MS = 24 * 60 * 60_000; // ... per day

type Db = Pick<SupabaseClient, "from">;

export type SiteRef = { projectId: string; ownerId: string; name: string; language: "en" | "ur"; notifyEmail: boolean };

export type AcceptResult =
  | { status: "ok"; id: string; site: SiteRef; data: Record<string, unknown> }
  /** Honeypot filled or sent too fast: answer "ok" to the bot, store nothing. */
  | { status: "spam" }
  | { status: "rejected"; error: SubmissionError; site?: SiteRef };

/** The published project behind a slug (with its published snapshot), or null (unknown, unpublished). */
export async function publishedSite(db: Db, slug: string): Promise<{ ref: SiteRef; site: SiteSchema | null } | null> {
  if (!checkSlug(slug).ok) return null;
  const { data, error } = await db
    .from("projects")
    .select("id, owner_id, published_site, notify_email")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = (data.published_site ?? {}) as { name?: string; language?: string };
  const parsed = SiteSchemaZod.safeParse(data.published_site);
  return {
    ref: {
      projectId: data.id as string,
      ownerId: data.owner_id as string,
      name: raw.name ?? "Your website",
      language: raw.language === "ur" ? "ur" : "en",
      notifyEmail: data.notify_email !== false,
    },
    site: parsed.success ? parsed.data : null,
  };
}

export async function publishedSiteRef(db: Db, slug: string): Promise<SiteRef | null> {
  return (await publishedSite(db, slug))?.ref ?? null;
}

/** A visible section of the published site by id and type. */
function findSection<T extends Section["type"]>(site: SiteSchema | null, id: string, type: T): Extract<Section, { type: T }> | null {
  const section = site?.sections.find((s) => s.id === id && s.type === type && !s.hidden);
  return (section as Extract<Section, { type: T }> | undefined) ?? null;
}

/**
 * Times already booked on `date` in one booking section (cancelled and spam bookings free their slot).
 * Only times and durations: never names or phone numbers.
 */
export async function takenSlots(db: Db, projectId: string, sectionId: string, date: string, now = Date.now()): Promise<TakenSlot[]> {
  // Bookable up to BOOKING_DAYS_AHEAD days ahead, so a booking for `date` was made at most that long (+1 day) ago.
  const since = new Date(now - (BOOKING_DAYS_AHEAD + 2) * 24 * 60 * 60_000).toISOString();
  const { data, error } = await db
    .from("submissions")
    .select("data, status")
    .eq("project_id", projectId)
    .eq("kind", "booking")
    .gte("created_at", since);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { data: Record<string, unknown>; status: string }[])
    .filter((r) => r.status !== "cancelled" && r.status !== "spam" && r.data?.date === date && r.data?.section === sectionId && typeof r.data?.time === "string")
    .map((r) => ({ time: r.data.time as string, durationMin: Number(r.data.durationMin) || 30 }));
}

type Built = { ok: true; data: Record<string, unknown> } | { ok: false; error: SubmissionError };

/** Orders: priced from the PUBLISHED menu (the browser only sends item indexes and quantities). */
function buildOrder(site: SiteSchema | null, req: OrderRequest): Built {
  const menu = findSection(site, req.section, "menu");
  if (!menu) return { ok: false, error: "unavailable" };
  const priced = priceOrder(menu.props.items, req.items);
  if (!priced.ok) return { ok: false, error: "unavailable" };
  const customer = { name: req.name, phone: req.phone, pickup: req.pickup, ...(req.address ? { address: req.address } : {}), ...(req.note ? { note: req.note } : {}) };
  return { ok: true, data: { ...customer, section: req.section, ...priced.order } };
}

/** Bookings: the service must exist and the time must be a free, future slot inside opening hours. */
async function buildBooking(db: Db, site: SiteSchema | null, projectId: string, req: BookingRequest, now: number): Promise<Built> {
  const booking = findSection(site, req.section, "booking");
  const service = booking?.props.services[req.service];
  if (!booking || !service) return { ok: false, error: "unavailable" };
  if (!isBookableDate(req.date, now)) return { ok: false, error: "slotTaken" };
  const slots = generateSlots({ hours: booking.props.openingHours, date: req.date, slotMinutes: booking.props.slotMinutes, durationMin: service.durationMin, now });
  const free = freeSlots(slots, await takenSlots(db, projectId, booking.id, req.date, now), service.durationMin);
  if (!free.includes(req.time)) return { ok: false, error: "slotTaken" };
  return {
    ok: true,
    data: {
      name: req.name,
      phone: req.phone,
      ...(req.note ? { note: req.note } : {}),
      section: booking.id,
      service: service.name,
      durationMin: service.durationMin,
      ...(service.price ? { price: service.price } : {}),
      date: req.date,
      time: req.time,
    },
  };
}

async function countSince(db: Db, column: "ip_hash" | "project_id", value: string, sinceMs: number, now: number) {
  // created_at >= since, newest first; head + exact count returns only the number.
  const since = new Date(now - sinceMs).toISOString();
  const { count, error } = await db.from("submissions").select("id", { count: "exact", head: true }).eq(column, value).gte("created_at", since);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function acceptSubmission(
  db: Db,
  { slug, kind, fields, ipHash, now = Date.now() }: { slug: string; kind: SubmissionKind; fields: Record<string, unknown>; ipHash: string; now?: number },
): Promise<AcceptResult> {
  const published = await publishedSite(db, slug);
  if (!published) return { status: "rejected", error: "notPublished" };
  const site = published.ref;

  // Spam: the hidden field must be empty; a form filled in under MIN_FILL_MS is a bot.
  // (No start time = the page ran without JavaScript; then the honeypot and rate limits still apply.)
  if (String(fields[HONEYPOT_FIELD] ?? "").trim() !== "") return { status: "spam" };
  const started = Number(fields[STARTED_FIELD]);
  if (Number.isFinite(started) && started > 0 && now - started < MIN_FILL_MS) return { status: "spam" };

  const schema = SCHEMAS[kind];
  const parsed = schema.safeParse(fields);
  if (!parsed.success) {
    const emailOrPhone = parsed.error.issues.some((i) => i.message === "emailOrPhone");
    return { status: "rejected", error: emailOrPhone ? "emailOrPhone" : "invalid", site };
  }

  if ((await countSince(db, "ip_hash", ipHash, LIMIT_PER_IP_WINDOW_MS, now)) >= LIMIT_PER_IP) return { status: "rejected", error: "rateLimited", site };
  if ((await countSince(db, "project_id", site.projectId, LIMIT_PER_SITE_WINDOW_MS, now)) >= LIMIT_PER_SITE) return { status: "rejected", error: "rateLimited", site };

  let data = parsed.data as Record<string, unknown>;
  if (kind === "order" || kind === "booking") {
    const built = kind === "order" ? buildOrder(published.site, parsed.data as OrderRequest) : await buildBooking(db, published.site, site.projectId, parsed.data as BookingRequest, now);
    if (!built.ok) return { status: "rejected", error: built.error, site };
    data = built.data;
  }
  const { data: row, error } = await db
    .from("submissions")
    .insert({ project_id: site.projectId, kind, data, ip_hash: ipHash, created_at: new Date(now).toISOString() })
    .select("id")
    .single();
  if (error || !row) throw new Error(error?.message ?? "insert failed");
  return { status: "ok", id: (row as { id: string }).id, site, data };
}
