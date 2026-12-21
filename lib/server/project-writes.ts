import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROJECT_COLUMNS, projectName, rowToProject, type Project, type ProjectRow } from "@/lib/project-schema";
import type { SiteSchema } from "@/types/site";

/**
 * Project writes, on the server only. The caller (app/api/projects) has already verified the user and
 * Zod-validated the site; this code writes with the service role, so EVERY query is scoped to owner_id here.
 */

export const MAX_PROJECTS_PER_USER = 200;

export type WriteResult =
  | { status: "ok"; project: Project }
  | { status: "conflict"; serverUpdatedAt: number }
  | { status: "not-found" }
  | { status: "limit" }
  | { status: "error"; message: string };

type Db = Pick<SupabaseClient, "from">;

const toResult = (row: unknown): WriteResult => {
  const project = row ? rowToProject(row as ProjectRow) : null;
  return project ? { status: "ok", project } : { status: "error", message: "Saved row could not be read back" };
};

export async function createProjectFor(db: Db, ownerId: string, site: SiteSchema): Promise<WriteResult> {
  const { count, error: countError } = await db.from("projects").select("id", { count: "exact", head: true }).eq("owner_id", ownerId);
  if (countError) return { status: "error", message: countError.message };
  if ((count ?? 0) >= MAX_PROJECTS_PER_USER) return { status: "limit" };

  // Millisecond timestamps (not Postgres' microseconds), so the client's copy compares equal on the next save.
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("projects")
    .insert({ owner_id: ownerId, name: projectName(site), site, created_at: now, updated_at: now })
    .select(PROJECT_COLUMNS)
    .single();
  if (error) return { status: "error", message: error.message };
  return toResult(data);
}

/**
 * Save with a simple optimistic check: the update only matches if updated_at is still the version the tab
 * loaded (`baseUpdatedAt`). Postgres re-checks that condition under the row lock, so two racing saves
 * cannot both win.
 */
export async function saveProjectFor(
  db: Db,
  ownerId: string,
  id: string,
  { site, baseUpdatedAt, force }: { site: SiteSchema; baseUpdatedAt: number; force?: boolean },
): Promise<WriteResult> {
  const now = new Date(Math.max(Date.now(), baseUpdatedAt + 1)).toISOString();
  let query = db.from("projects").update({ name: projectName(site), site, updated_at: now }).eq("id", id).eq("owner_id", ownerId);
  if (!force) query = query.eq("updated_at", new Date(baseUpdatedAt).toISOString());
  const { data, error } = await query.select(PROJECT_COLUMNS);
  if (error) return { status: "error", message: error.message };
  if (data && data.length > 0) return toResult(data[0]);

  // Nothing matched: either it was changed elsewhere (conflict) or it is not this user's project.
  const { data: current, error: readError } = await db.from("projects").select("updated_at").eq("id", id).eq("owner_id", ownerId).maybeSingle();
  if (readError) return { status: "error", message: readError.message };
  if (!current) return { status: "not-found" };
  return { status: "conflict", serverUpdatedAt: Date.parse((current as { updated_at: string }).updated_at) };
}
