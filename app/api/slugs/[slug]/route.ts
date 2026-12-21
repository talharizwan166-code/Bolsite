import { isCloudId } from "@/lib/project-schema";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";
import { slugAvailability } from "@/lib/server/publish";
import { fail } from "@/lib/server/request";

/**
 * GET /api/slugs/[slug]?project=<id> → { available: true } | { available: false, reason }
 * Live availability check for the Publish dialog. Signed-in users only; answers yes/no, never who owns a slug.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user) return fail(401, "Sign in to publish");
  if (!supabaseAdminConfigured()) return fail(503, "Publishing is not configured on this server");
  const project = new URL(request.url).searchParams.get("project");
  try {
    const result = await slugAvailability(getSupabaseAdmin(), slug, project && isCloudId(project) ? project : null);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[slugs] check failed:", err instanceof Error ? err.message : err);
    return fail(500, "Could not check that address");
  }
}
