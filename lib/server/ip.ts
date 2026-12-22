import "server-only";
import { createHash } from "node:crypto";

/** The visitor's IP as Vercel / a proxy reports it (first x-forwarded-for entry), or "unknown". */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Salted SHA-256 of an IP (hex). Only the hash is stored, for rate limits; the raw IP never is.
 * Salt: IP_HASH_SALT if set, otherwise derived from the (secret) service role key, so it is never public.
 * `scope` separates uses (e.g. a daily-rotating salt for visitor stats).
 */
export function hashIp(ip: string, scope = "submissions"): string {
  const base = process.env.IP_HASH_SALT || createHash("sha256").update(`bolsite:${process.env.SUPABASE_SERVICE_ROLE_KEY ?? "dev"}`).digest("hex");
  return createHash("sha256").update(`${base}:${scope}:${ip}`).digest("hex");
}
