import { CreateBodySchema, MAX_PROJECT_BYTES } from "@/lib/project-schema";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";
import { createProjectFor, MAX_PROJECTS_PER_USER } from "@/lib/server/project-writes";
import { fail, readJson } from "@/lib/server/request";

/** POST /api/projects { site } → 201 { project }. Signed-in users only; the site is Zod-validated here. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Sign in to save projects online");
  if (!supabaseAdminConfigured()) return fail(503, "Cloud save is not configured on this server");

  const body = await readJson(request, CreateBodySchema, MAX_PROJECT_BYTES);
  if ("response" in body) return body.response;

  const result = await createProjectFor(getSupabaseAdmin(), user.id, body.data.site);
  if (result.status === "ok") return Response.json({ project: result.project }, { status: 201 });
  if (result.status === "limit") return fail(403, `You can have up to ${MAX_PROJECTS_PER_USER} projects. Delete one first.`);
  console.error("[projects] create failed:", result.status === "error" ? result.message : result.status);
  return fail(500, "Could not save the project. Try again.");
}
