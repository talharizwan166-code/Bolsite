import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayIn } from "@/lib/booking";
import { checkSlug } from "@/lib/slug";
import { isBot, referrerKey } from "@/lib/stats";
import { hashIp } from "./ip";

/**
 * Counting a page view of a published site (service role; called only by the public beacon API).
 * Stored: daily totals per site (views, unique visitors, referrer domain counts) via record_page_view.
 * The unique-visitor key is a salted hash of IP + user agent whose salt includes the date, so the same person
 * gets a different key every day; those keys are deleted once their day is over.
 */

type Db = Pick<SupabaseClient, "from" | "rpc">;

export type ViewOutcome = "counted" | "bot" | "not-found";

let lastCleanup = "";

/** Delete visitor hashes of past days (at most once per server instance per day). */
async function cleanupOldVisitors(db: Db, today: string) {
  if (lastCleanup === today) return;
  lastCleanup = today;
  const { error } = await db.from("page_view_visitors").delete().lt("day", today);
  if (error) {
    lastCleanup = "";
    console.error("[views] cleanup failed:", error.message);
  }
}

export function visitorHash(ip: string, userAgent: string, day: string): string {
  return hashIp(`${ip}|${userAgent}`, `visit:${day}`);
}

export async function recordView(
  db: Db,
  { slug, ip, userAgent, referrer, ownHost, now = Date.now() }: { slug: string; ip: string; userAgent: string; referrer: string; ownHost: string; now?: number },
): Promise<ViewOutcome> {
  if (isBot(userAgent)) return "bot";
  if (!checkSlug(slug).ok) return "not-found";
  const { data, error } = await db.from("projects").select("id").eq("slug", slug).eq("published", true).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return "not-found";
  const day = todayIn(now);
  const { error: rpcError } = await db.rpc("record_page_view", {
    p_project: (data as { id: string }).id,
    p_day: day,
    p_visitor: visitorHash(ip, userAgent, day),
    p_referrer: referrerKey(referrer, ownHost),
  });
  if (rpcError) throw new Error(rpcError.message);
  await cleanupOldVisitors(db, day);
  return "counted";
}
