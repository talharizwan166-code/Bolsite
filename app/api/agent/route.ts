import { z } from "zod";
import { AIError, RateLimitError } from "@/lib/ai";
import { AgentRejectedError, runAgent } from "@/lib/agent";
import { SiteSchema } from "@/lib/schema";
import { clientIp, hashIp } from "@/lib/server/ip";
import { createLimiter, tooManyRequests } from "@/lib/server/rate-limit";

/** POST /api/agent: { command, site, selection?, lastEditedSectionId?, history } → { operations, message } | { error } */

const MAX_BODY_BYTES = 200_000;

const BodySchema = z.object({
  command: z.string().trim().min(1, "Command is empty").max(500, "Command is too long (max 500 characters)"),
  site: SiteSchema,
  selection: z.object({ sectionId: z.string().max(32), field: z.string().max(40).optional() }).nullish(),
  lastEditedSectionId: z.string().max(32).nullish(),
  history: z
    .array(z.union([z.string().max(500), z.object({ command: z.string().max(500), result: z.string().max(400) })]))
    .max(6)
    .default([]),
});

/**
 * Anyone can use the editor without an account, so this route is public: per-IP limits stop one client from
 * using up the shared Groq quota (free tier: ~100 commands a day). Per server instance (in memory).
 */
const perMinute = createLimiter({ limit: 12, windowMs: 60_000 });
const perDay = createLimiter({ limit: 150, windowMs: 24 * 60 * 60_000 });

const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  Response.json({ error, ...extra }, { status });

export async function POST(request: Request) {
  const who = hashIp(clientIp(request.headers), "agent");
  if (!perMinute(who)) return tooManyRequests("Too many commands in a minute. Wait a moment and try again.", 60);
  if (!perDay(who)) return tooManyRequests("You have reached today's limit of AI commands. Try again tomorrow.", 3600);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return fail(413, "Request is too large");
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return fail(413, "Request is too large");

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail(400, "Body must be JSON");
  }
  const body = BodySchema.safeParse(json);
  if (!body.success) {
    return fail(400, `Invalid request: ${body.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ")}`);
  }

  try {
    const result = await runAgent(body.data);
    return Response.json(result);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return Response.json(
        { error: err.message, code: "rate_limited", retryAfter: err.retryAfterSeconds },
        { status: 429, headers: err.retryAfterSeconds ? { "Retry-After": String(Math.ceil(err.retryAfterSeconds)) } : {} },
      );
    }
    if (err instanceof AgentRejectedError) {
      console.warn("[agent] rejected:", body.data.command, err.details);
      return fail(422, err.message, { details: err.details });
    }
    if (err instanceof AIError) {
      console.error("[agent] AI error:", err.message);
      return fail(err.status, err.publicMessage);
    }
    console.error("[agent] unexpected:", err);
    return fail(500, "Something went wrong on the server. Try again.");
  }
}
