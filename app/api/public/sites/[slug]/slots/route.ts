import { isBookableDate } from "@/lib/booking";
import { clientIp, hashIp } from "@/lib/server/ip";
import { createLimiter } from "@/lib/server/rate-limit";
import { publishedSite, takenSlots } from "@/lib/server/submissions";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";

/**
 * GET /api/public/sites/[slug]/slots?section=<booking section id>&date=YYYY-MM-DD
 * → { taken: [{ time: "10:30", durationMin: 30 }] }: the times already booked that day, so the booking form can
 * hide them. No names, phones or ids: nothing personal. The form computes free slots itself (lib/booking.ts);
 * the submissions API checks again when the booking is sent.
 */

const perIp = createLimiter({ limit: 60, windowMs: 60_000 });
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  const url = new URL(request.url);
  const section = url.searchParams.get("section") ?? "";
  const date = url.searchParams.get("date") ?? "";
  if (!/^[\w-]{1,32}$/.test(section) || !isBookableDate(date, Date.now())) return Response.json({ error: "invalid" }, { status: 400, headers: NO_STORE });
  if (!perIp(hashIp(clientIp(request.headers), "slots"))) return Response.json({ error: "rateLimited" }, { status: 429, headers: NO_STORE });
  if (!supabaseAdminConfigured()) return Response.json({ error: "server" }, { status: 503, headers: NO_STORE });

  try {
    const db = getSupabaseAdmin();
    const published = await publishedSite(db, slug);
    const exists = published?.site?.sections.some((s) => s.id === section && s.type === "booking" && !s.hidden);
    if (!published || !exists) return Response.json({ error: "notPublished" }, { status: 404, headers: NO_STORE });
    const taken = await takenSlots(db, published.ref.projectId, section, date);
    return Response.json({ taken }, { headers: NO_STORE });
  } catch (err) {
    console.error("[slots] failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "server" }, { status: 500, headers: NO_STORE });
  }
}
