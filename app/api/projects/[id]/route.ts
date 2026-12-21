import { isCloudId, MAX_PROJECT_BYTES, SaveBodySchema } from "@/lib/project-schema";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";
import { saveProjectFor } from "@/lib/server/project-writes";
import { fail, readJson } from "@/lib/server/request";

/**
 * PUT /api/projects/[id] { site, baseUpdatedAt, force? }
 * → 200 { project } | 409 { serverUpdatedAt } (changed in another tab) | 404 (not yours / gone) | 400 | 401.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isCloudId(id)) return fail(404, "Project not found");
  const user = await getCurrentUser();
  if (!user) return fail(401, "Sign in to save projects online");
  if (!supabaseAdminConfigured()) return fail(503, "Cloud save is not configured on this server");

  const body = await readJson(request, SaveBodySchema, MAX_PROJECT_BYTES);
  if ("response" in body) return body.response;

  const result = await saveProjectFor(getSupabaseAdmin(), user.id, id, body.data);
  switch (result.status) {
    case "ok":
      return Response.json({ project: result.project });
    case "conflict":
      return fail(409, "This project was changed in another tab", { serverUpdatedAt: result.serverUpdatedAt });
    case "not-found":
      return fail(404, "Project not found");
    default:
      console.error("[projects] save failed:", result.status === "error" ? result.message : result.status);
      return fail(500, "Could not save the project. Try again.");
  }
}
