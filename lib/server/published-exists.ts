import "server-only";
import { checkSlug } from "@/lib/slug";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";

/**
 * Used by proxy.ts so /s/<slug> for an unknown or unpublished slug answers with a real 404 status.
 * (The page itself streams with Cache Components, which fixes the status at 200 before notFound() runs.)
 *
 * Only "exists" answers are remembered, for 60 s per server instance, so a published site costs one tiny
 * query per minute; a just-published site is never blocked by a stale "missing". After unpublishing, the
 * page itself still renders the not-found UI (with noindex) for up to 60 s.
 */

const POSITIVE_TTL_MS = 60_000;
const known = new Map<string, number>();

/** true / false, or null when it cannot be checked (Supabase down or not configured): let the page decide. */
export async function publishedSlugExists(slug: string): Promise<boolean | null> {
  if (!checkSlug(slug).ok) return false;
  if (!supabaseAdminConfigured()) return null;
  const until = known.get(slug);
  if (until && until > Date.now()) return true;
  try {
    const { data, error } = await getSupabaseAdmin().from("projects").select("id").eq("slug", slug).eq("published", true).limit(1);
    if (error) return null;
    const exists = (data?.length ?? 0) > 0;
    if (exists) {
      if (known.size > 5000) known.clear();
      known.set(slug, Date.now() + POSITIVE_TTL_MS);
    } else known.delete(slug);
    return exists;
  } catch {
    return null;
  }
}

/** Self-contained 404 page (no app CSS needed), same words as app/s/[slug]/not-found.tsx. */
export const NOT_FOUND_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Site not found</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#fff;color:#171717;text-align:center;padding:2rem}
p{color:#525252;max-width:28rem}small{color:#737373;letter-spacing:.08em}a{display:inline-block;margin-top:1rem;background:#171717;color:#fff;border-radius:.5rem;padding:.5rem 1rem;text-decoration:none;font-size:.875rem}</style>
</head><body><main><small>404</small><h1>This site is not available</h1>
<p>The address may be mistyped, or the owner has not published this site yet.</p>
<p lang="ur" dir="rtl">یہ ویب سائٹ دستیاب نہیں ہے۔</p><a href="/">Made with BolSite</a></main></body></html>`;
