import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HONEYPOT_FIELD, MIN_FILL_MS, SCHEMAS, STARTED_FIELD, type SubmissionError, type SubmissionKind } from "@/lib/submission-schema";
import { checkSlug } from "@/lib/slug";

/**
 * Accepting a submission from a published site (service role, called only by the public API route).
 * Order of checks: site published → spam (honeypot, too fast) → validation → rate limits → insert.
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

/** The published project behind a slug, or null (unknown, unpublished). */
export async function publishedSiteRef(db: Db, slug: string): Promise<SiteRef | null> {
  if (!checkSlug(slug).ok) return null;
  const { data, error } = await db
    .from("projects")
    .select("id, owner_id, published_site, notify_email")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const site = (data.published_site ?? {}) as { name?: string; language?: string };
  return {
    projectId: data.id as string,
    ownerId: data.owner_id as string,
    name: site.name ?? "Your website",
    language: site.language === "ur" ? "ur" : "en",
    notifyEmail: data.notify_email !== false,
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
  const site = await publishedSiteRef(db, slug);
  if (!site) return { status: "rejected", error: "notPublished" };

  // Spam: the hidden field must be empty; a form filled in under MIN_FILL_MS is a bot.
  // (No start time = the page ran without JavaScript; then the honeypot and rate limits still apply.)
  if (String(fields[HONEYPOT_FIELD] ?? "").trim() !== "") return { status: "spam" };
  const started = Number(fields[STARTED_FIELD]);
  if (Number.isFinite(started) && started > 0 && now - started < MIN_FILL_MS) return { status: "spam" };

  const schema = SCHEMAS[kind];
  if (!schema) return { status: "rejected", error: "invalid", site };
  const parsed = schema.safeParse(fields);
  if (!parsed.success) {
    const emailOrPhone = parsed.error.issues.some((i) => i.message === "emailOrPhone");
    return { status: "rejected", error: emailOrPhone ? "emailOrPhone" : "invalid", site };
  }

  if ((await countSince(db, "ip_hash", ipHash, LIMIT_PER_IP_WINDOW_MS, now)) >= LIMIT_PER_IP) return { status: "rejected", error: "rateLimited", site };
  if ((await countSince(db, "project_id", site.projectId, LIMIT_PER_SITE_WINDOW_MS, now)) >= LIMIT_PER_SITE) return { status: "rejected", error: "rateLimited", site };

  const data = parsed.data as Record<string, unknown>;
  const { data: row, error } = await db
    .from("submissions")
    .insert({ project_id: site.projectId, kind, data, ip_hash: ipHash, created_at: new Date(now).toISOString() })
    .select("id")
    .single();
  if (error || !row) throw new Error(error?.message ?? "insert failed");
  return { status: "ok", id: (row as { id: string }).id, site, data };
}
