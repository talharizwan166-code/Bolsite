import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SiteSchema } from "@/lib/schema";
import { checkSlug } from "@/lib/slug";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";
import type { SiteSchema as Site } from "@/types/site";

/**
 * Public read of a published site, for /s/[slug].
 *
 * Choice (Prompt 10.1, point 5): a SERVER-ONLY function with the service role, not an RLS policy for anon.
 * The projects table also holds every owner's unpublished drafts; giving `anon` any SELECT on it (even
 * limited by a policy to published rows) would expose columns like `site` (the draft) and `owner_id` to
 * anyone with the public anon key. Here the query is fixed: published rows only, by slug, and only the
 * snapshot columns leave the server.
 *
 * Cached with `use cache` and tagged per slug; publish / unpublish call revalidateTag(publishedTag(slug)).
 */

export const publishedTag = (slug: string) => `published-site:${slug}`;

export type PublishedSite = { projectId: string; slug: string; site: Site; publishedAt: string };

export async function getPublishedSite(slug: string): Promise<PublishedSite | null> {
  "use cache";
  cacheTag(publishedTag(slug));
  cacheLife("max");

  if (!checkSlug(slug).ok || !supabaseAdminConfigured()) return null;
  const { data, error } = await getSupabaseAdmin()
    .from("projects")
    .select("id, slug, published_site, published_at")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) throw new Error(`Could not load published site: ${error.message}`); // not cached as "missing"
  if (!data) return null;
  const site = SiteSchema.safeParse(data.published_site);
  if (!site.success) return null;
  return { projectId: data.id as string, slug: data.slug as string, site: site.data as Site, publishedAt: data.published_at as string };
}
