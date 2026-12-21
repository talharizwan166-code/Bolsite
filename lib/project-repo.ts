import type { SupabaseClient } from "@supabase/supabase-js";
import { isCloudId, PROJECT_COLUMNS, projectName, rowToProject, type Project, type ProjectRow } from "@/lib/project-schema";
import { deleteProject, getProject, listProjects, makeProject, saveProject } from "@/lib/projects";
import type { SiteSchema } from "@/types/site";

/**
 * ONE interface for saved projects, two stores:
 * - LocalRepo: IndexedDB in this browser (logged out, or Supabase not configured).
 * - CloudRepo: Supabase for signed-in users. Reads and deletes go straight to Supabase (RLS: own rows only);
 *   creates and saves go through /api/projects, which validates the site with Zod on the server.
 * The editor (use-project-sync) and /projects only use this interface.
 */

export type SaveResult =
  | { ok: true; project: Project }
  /** Someone (another tab or device) saved this project after this tab loaded it. */
  | { ok: false; reason: "conflict"; serverUpdatedAt: number }
  | { ok: false; reason: "unavailable" | "not-found" | "invalid" | "signed-out" | "error"; message?: string };

export interface ProjectRepo {
  readonly kind: "local" | "cloud";
  /** Most recently edited first. Local never throws (blocked storage = []); cloud throws RepoError when offline. */
  list(): Promise<Project[]>;
  get(id: string): Promise<Project | null>;
  /** Store a new project made from `site`. null when it could not be stored. */
  create(site: SiteSchema): Promise<Project | null>;
  /**
   * Save an existing project. `project.updatedAt` is the version this tab last loaded or saved; if the stored
   * copy is newer, the result is a conflict unless `force` ("Keep mine").
   */
  save(project: Project, opts?: { force?: boolean }): Promise<SaveResult>;
  duplicate(project: Project): Promise<Project | null>;
  delete(id: string): Promise<boolean>;
}

export class RepoError extends Error {}

const copyName = (name: string) => `${name} (copy)`.slice(0, 80);

/* ------------------------------------------------------------------ */
/* Local (IndexedDB)                                                   */
/* ------------------------------------------------------------------ */

export function createLocalRepo(): ProjectRepo {
  return {
    kind: "local",
    list: listProjects,
    get: getProject,
    async create(site) {
      const project = makeProject(site);
      return (await saveProject(project)) ? project : null;
    },
    async save(project, opts) {
      const stored = await getProject(project.id);
      if (stored && stored.updatedAt > project.updatedAt && !opts?.force) {
        return { ok: false, reason: "conflict", serverUpdatedAt: stored.updatedAt };
      }
      // Strictly newer than both copies, so the other tab detects this save even within the same millisecond.
      const next: Project = { ...project, name: projectName(project.site), updatedAt: Math.max(Date.now(), project.updatedAt + 1, (stored?.updatedAt ?? 0) + 1) };
      return (await saveProject(next)) ? { ok: true, project: next } : { ok: false, reason: "unavailable" };
    },
    async duplicate(project) {
      const copy = makeProject({ ...project.site, name: copyName(project.name) });
      return (await saveProject(copy)) ? copy : null;
    },
    delete: deleteProject,
  };
}

/* ------------------------------------------------------------------ */
/* Cloud (Supabase)                                                    */
/* ------------------------------------------------------------------ */

type CloudDeps = { supabase: Pick<SupabaseClient, "from">; fetch?: typeof fetch };

export function createCloudRepo({ supabase, fetch: fetcher = (...args) => fetch(...args) }: CloudDeps): ProjectRepo {
  const send = async (url: string, method: "POST" | "PUT", body: unknown) => {
    try {
      const res = await fetcher(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { project?: Project; serverUpdatedAt?: number; error?: string };
      return { status: res.status, json };
    } catch {
      return { status: 0, json: { error: "Network error" } };
    }
  };

  const create = async (site: SiteSchema) => {
    const { status, json } = await send("/api/projects", "POST", { site });
    return status === 201 && json.project ? json.project : null;
  };

  return {
    kind: "cloud",
    async list() {
      const { data, error } = await supabase.from("projects").select(PROJECT_COLUMNS).order("updated_at", { ascending: false });
      if (error) throw new RepoError(error.message);
      return ((data ?? []) as ProjectRow[]).map(rowToProject).filter((p): p is Project => p !== null);
    },
    async get(id) {
      if (!isCloudId(id)) return null;
      const { data, error } = await supabase.from("projects").select(PROJECT_COLUMNS).eq("id", id).maybeSingle();
      if (error) throw new RepoError(error.message);
      return data ? rowToProject(data as ProjectRow) : null;
    },
    create,
    async save(project, opts) {
      if (!isCloudId(project.id)) return { ok: false, reason: "not-found" };
      const { status, json } = await send(`/api/projects/${project.id}`, "PUT", {
        site: project.site,
        baseUpdatedAt: project.updatedAt,
        force: opts?.force || undefined,
      });
      if (status === 200 && json.project) return { ok: true, project: json.project };
      if (status === 409 && typeof json.serverUpdatedAt === "number") return { ok: false, reason: "conflict", serverUpdatedAt: json.serverUpdatedAt };
      const reason = status === 400 || status === 413 ? "invalid" : status === 401 ? "signed-out" : status === 404 ? "not-found" : "error";
      return { ok: false, reason, message: json.error };
    },
    duplicate: (project) => create({ ...project.site, name: copyName(project.name) }),
    async delete(id) {
      if (!isCloudId(id)) return false;
      const { error } = await supabase.from("projects").delete().eq("id", id);
      return !error;
    },
  };
}
