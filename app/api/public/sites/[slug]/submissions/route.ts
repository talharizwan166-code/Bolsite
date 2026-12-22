import { after } from "next/server";
import { SUBMISSION_KINDS, type SubmissionError, type SubmissionKind } from "@/lib/submission-schema";
import { clientIp, hashIp } from "@/lib/server/ip";
import { appUrlFrom, notifyOwner } from "@/lib/server/notify";
import { acceptSubmission } from "@/lib/server/submissions";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";

/**
 * POST /api/public/sites/[slug]/submissions — anonymous visitors of a published site send a message.
 *
 * - fetch from the page (JSON, `Accept: application/json`) → JSON { ok } / { ok: false, error }.
 * - plain form POST without JavaScript (urlencoded) → 303 redirect back to /s/<slug>?sent=1 (or sent=0&error=…).
 * - CORS: no Access-Control-Allow-* headers, and JSON requests from another origin are refused, so only the
 *   site's own pages can call it with fetch. Plain form posts are allowed from anywhere (exported HTML files).
 * - Never returns other people's data: only ok / an error code.
 */

const MAX_BODY_BYTES = 20_000;
const STATUS: Record<SubmissionError, number> = { invalid: 400, emailOrPhone: 400, notPublished: 404, rateLimited: 429, server: 500, slotTaken: 409, unavailable: 422 };

type Parsed = { fields: Record<string, unknown>; json: boolean } | { error: Response };

async function readBody(request: Request): Promise<Parsed> {
  const type = request.headers.get("content-type") ?? "";
  const json = type.includes("application/json");
  if (!json && !type.includes("application/x-www-form-urlencoded")) return { error: new Response("Unsupported content type", { status: 415 }) };
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return { error: new Response("Too large", { status: 413 }) };
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return { error: new Response("Too large", { status: 413 }) };
  if (!json) return { fields: Object.fromEntries(new URLSearchParams(raw)), json };
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return { error: Response.json({ ok: false, error: "invalid" }, { status: 400 }) };
    return { fields: value as Record<string, unknown>, json };
  } catch {
    return { error: Response.json({ ok: false, error: "invalid" }, { status: 400 }) };
  }
}

/** `after()` keeps the function alive on Vercel until the task ends. Outside a request (unit tests) just start it. */
function runAfterResponse(task: () => Promise<unknown>) {
  try {
    after(task);
  } catch {
    void task();
  }
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // same-origin GET/HEAD-style requests and some older browsers omit it
  return origin === new URL(request.url).origin;
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  const body = await readBody(request);
  if ("error" in body) return body.error;
  const wantsJson = body.json || (request.headers.get("accept") ?? "").includes("application/json");

  const reply = (result: { ok: true } | { ok: false; error: SubmissionError }) => {
    if (wantsJson) return Response.json(result, { status: result.ok ? 200 : STATUS[result.error], headers: { "Cache-Control": "no-store" } });
    const back = new URL(`/s/${encodeURIComponent(slug)}`, request.url);
    back.searchParams.set("sent", result.ok ? "1" : "0");
    if (!result.ok) back.searchParams.set("error", result.error);
    back.hash = "contact";
    return Response.redirect(back, 303);
  };

  if (body.json && !sameOrigin(request)) return Response.json({ ok: false, error: "invalid" }, { status: 403 });
  if (!supabaseAdminConfigured()) return reply({ ok: false, error: "server" });

  const kind = (typeof body.fields.kind === "string" ? body.fields.kind : "contact") as SubmissionKind;
  if (!SUBMISSION_KINDS.includes(kind)) return reply({ ok: false, error: "invalid" });

  try {
    const result = await acceptSubmission(getSupabaseAdmin(), {
      slug,
      kind,
      fields: body.fields,
      ipHash: hashIp(clientIp(request.headers)),
    });
    if (result.status === "spam") return reply({ ok: true }); // look successful to bots
    if (result.status === "rejected") return reply({ ok: false, error: result.error });
    // Email the owner after the response is sent (never blocks the visitor; failures are only logged).
    const appUrl = appUrlFrom(request.url);
    runAfterResponse(() => notifyOwner({ id: result.id, site: result.site, kind, data: result.data, createdAt: Date.now() }, { appUrl }));
    return reply({ ok: true });
  } catch (err) {
    console.error("[submissions] failed:", err instanceof Error ? err.message : err);
    return reply({ ok: false, error: "server" });
  }
}
