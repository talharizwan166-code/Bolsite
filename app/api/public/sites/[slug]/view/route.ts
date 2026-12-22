import { clientIp, hashIp } from "@/lib/server/ip";
import { recordView } from "@/lib/server/page-views";
import { createLimiter } from "@/lib/server/rate-limit";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";

/**
 * POST /api/public/sites/[slug]/view: the page-view beacon of a published site (navigator.sendBeacon).
 * Body (text, ≤ 1 KB): { "r": document.referrer }. Always answers 204 with no body (nothing to learn from it),
 * except for oversized bodies. Bots are ignored by user agent; each visitor counts at most 30 views a minute
 * per site (per server instance) so a reload loop cannot inflate the numbers.
 */

const MAX_BODY = 1024;
const perVisitor = createLimiter({ limit: 30, windowMs: 60_000 });
const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return new Response(null, { status: 413 });
  const raw = (await request.text()).slice(0, MAX_BODY + 1);
  if (raw.length > MAX_BODY) return new Response(null, { status: 413 });
  let referrer = "";
  try {
    const body = JSON.parse(raw || "{}") as { r?: unknown };
    if (typeof body.r === "string") referrer = body.r.slice(0, 500);
  } catch {
    // A beacon with a broken body still counts as a view without a referrer.
  }
  if (!supabaseAdminConfigured()) return done();

  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "";
  if (!perVisitor(`${slug}:${hashIp(`${ip}|${userAgent}`, "views-limit")}`)) return done();

  try {
    await recordView(getSupabaseAdmin(), { slug, ip, userAgent, referrer, ownHost: new URL(request.url).hostname });
  } catch (err) {
    console.error("[views] failed:", err instanceof Error ? err.message : err);
  }
  return done();
}
