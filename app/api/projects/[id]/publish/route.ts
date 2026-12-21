import { revalidateTag } from "next/cache";
import { z } from "zod";
import { isCloudId } from "@/lib/project-schema";
import { getSupabaseAdmin, supabaseAdminConfigured } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";
import { publishProjectFor, unpublishProjectFor } from "@/lib/server/publish";
import { publishedTag } from "@/lib/server/published-site";
import { fail, readJson } from "@/lib/server/request";

/**
 * POST /api/projects/[id]/publish { slug } → 200 { publish }  (also "Update live site")
 * DELETE /api/projects/[id]/publish → 200 { slug }             (unpublish)
 * Both refresh the cached public page right away (revalidateTag with expire: 0).
 */

const Body = z.object({ slug: z.string().max(60) });
type Ctx = { params: Promise<{ id: string }> };

async function guard(params: Ctx["params"]): Promise<{ response: Response } | { id: string; userId: string }> {
  const { id } = await params;
  if (!isCloudId(id)) return { response: fail(404, "Project not found") };
  const user = await getCurrentUser();
  if (!user) return { response: fail(401, "Sign in to publish") };
  if (!supabaseAdminConfigured()) return { response: fail(503, "Publishing is not configured on this server") };
  return { id, userId: user.id };
}

/** Owners must see their own change at once, so stale pages are never served after a publish. */
const refresh = (slug: string | null) => {
  if (slug) revalidateTag(publishedTag(slug), { expire: 0 });
};

export async function POST(request: Request, { params }: Ctx): Promise<Response> {
  const g = await guard(params);
  if ("response" in g) return g.response;
  const body = await readJson(request, Body, 2_000);
  if ("response" in body) return body.response;

  const result = await publishProjectFor(getSupabaseAdmin(), g.userId, g.id, body.data.slug);
  switch (result.status) {
    case "ok":
      refresh(result.publish.slug);
      if (result.previousSlug !== result.publish.slug) refresh(result.previousSlug);
      return Response.json({ publish: result.publish });
    case "invalid-slug":
      return fail(result.reason === "taken" ? 409 : 400, result.reason === "taken" ? "That address is already taken" : "That address is not allowed", { reason: result.reason });
    case "not-found":
      return fail(404, "Project not found");
    case "invalid-site":
      return fail(422, "This project's saved site is not valid. Make an edit and try again.");
    default:
      console.error("[publish] failed:", result.message);
      return fail(500, "Could not publish. Try again.");
  }
}

export async function DELETE(_request: Request, { params }: Ctx): Promise<Response> {
  const g = await guard(params);
  if ("response" in g) return g.response;
  const result = await unpublishProjectFor(getSupabaseAdmin(), g.userId, g.id);
  if (result.status === "ok") {
    refresh(result.slug);
    return Response.json({ slug: result.slug });
  }
  if (result.status === "not-found") return fail(404, "Project not found");
  console.error("[unpublish] failed:", result.message);
  return fail(500, "Could not unpublish. Try again.");
}
