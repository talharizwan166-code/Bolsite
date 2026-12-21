import { z } from "zod";
import { SiteSchema as SiteSchemaZod } from "@/lib/schema";
import type { SiteSchema } from "@/types/site";

/** A saved project, the same shape for both stores (IndexedDB and Supabase). Times are epoch milliseconds. */
export type Project = { id: string; name: string; site: SiteSchema; createdAt: number; updatedAt: number };

export const ProjectSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  site: SiteSchemaZod,
  createdAt: z.number(),
  updatedAt: z.number(),
});

/** A row of public.projects as Supabase returns it (only the columns BolSite reads for the editor). */
export type ProjectRow = { id: string; name: string; site: unknown; created_at: string; updated_at: string };
export const PROJECT_COLUMNS = "id, name, site, created_at, updated_at";

/** Row → Project, validated with Zod. Returns null for a row whose site JSON is not valid (it is skipped, never rendered). */
export function rowToProject(row: ProjectRow): Project | null {
  const parsed = ProjectSchema.safeParse({
    id: row.id,
    name: row.name,
    site: row.site,
    createdAt: Date.parse(row.created_at),
    updatedAt: Date.parse(row.updated_at),
  });
  return parsed.success ? (parsed.data as Project) : null;
}

/** Biggest request body /api/projects accepts (a site with many sections is ~20-60 KB). */
export const MAX_PROJECT_BYTES = 1_000_000;

/** PUT /api/projects/[id]: save the site. `baseUpdatedAt` = the updated_at this tab last loaded or saved. */
export const SaveBodySchema = z.object({
  site: SiteSchemaZod,
  baseUpdatedAt: z.number().int().nonnegative(),
  /** "Keep mine" after a conflict: overwrite whatever the other tab saved. */
  force: z.boolean().optional(),
});

/** POST /api/projects: create a project from a site (new site, duplicate, import, upload of local projects). */
export const CreateBodySchema = z.object({ site: SiteSchemaZod });

/** Cloud project ids are uuids (local ones look like prj_xxxxxxxxxx). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isCloudId = (id: string) => UUID.test(id);

export const projectName =(site: SiteSchema) => site.name.trim().slice(0, 80) || "Untitled site";
