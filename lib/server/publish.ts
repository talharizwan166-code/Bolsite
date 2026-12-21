import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublishInfo } from "@/lib/project-schema";
import { SiteSchema } from "@/lib/schema";
import { checkSlug, type SlugAvailability, type SlugProblem } from "@/lib/slug";

/**
 * Publishing, on the server only, with the service role: every query is scoped to the owner here.
 * Publishing copies the SAVED site (already Zod-validated when it was saved; checked again here) into
 * published_site. It does not touch updated_at, so publishing never causes an editor save conflict.
 */

type Db = Pick<SupabaseClient, "from">;

export type PublishResult =
  | { status: "ok"; publish: PublishInfo; previousSlug: string | null }
  | { status: "invalid-slug"; reason: SlugProblem | "taken" }
  | { status: "not-found" }
  | { status: "invalid-site" }
  | { status: "error"; message: string };

const UNIQUE_VIOLATION = "23505";

/** Is `slug` free for this project? (Its own current slug counts as available.) */
export async function slugAvailability(db: Db, slug: string, projectId: string | null): Promise<SlugAvailability> {
  const format = checkSlug(slug);
  if (!format.ok) return { available: false, reason: format.reason };
  const { data, error } = await db.from("projects").select("id").eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || (projectId && (data as { id: string }).id === projectId)) return { available: true };
  return { available: false, reason: "taken" };
}

export async function publishProjectFor(db: Db, ownerId: string, id: string, slug: string): Promise<PublishResult> {
  const format = checkSlug(slug);
  if (!format.ok) return { status: "invalid-slug", reason: format.reason };

  const { data: row, error: readError } = await db.from("projects").select("site, slug").eq("id", id).eq("owner_id", ownerId).maybeSingle();
  if (readError) return { status: "error", message: readError.message };
  if (!row) return { status: "not-found" };
  const site = SiteSchema.safeParse((row as { site: unknown }).site);
  if (!site.success) return { status: "invalid-site" };

  const publishedAt = new Date().toISOString();
  const { data, error } = await db
    .from("projects")
    .update({ slug, published: true, published_site: site.data, published_at: publishedAt })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("id");
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { status: "invalid-slug", reason: "taken" };
    return { status: "error", message: error.message };
  }
  if (!data || data.length === 0) return { status: "not-found" };
  return {
    status: "ok",
    previousSlug: (row as { slug: string | null }).slug,
    publish: { slug, published: true, publishedAt: Date.parse(publishedAt), publishedSite: site.data },
  };
}

/** Take the site offline. The slug stays reserved for this project, so publishing again reuses it. */
export async function unpublishProjectFor(db: Db, ownerId: string, id: string): Promise<{ status: "ok"; slug: string | null } | { status: "not-found" } | { status: "error"; message: string }> {
  const { data, error } = await db
    .from("projects")
    .update({ published: false, published_site: null, published_at: null })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("slug");
  if (error) return { status: "error", message: error.message };
  if (!data || data.length === 0) return { status: "not-found" };
  return { status: "ok", slug: (data[0] as { slug: string | null }).slug };
}
