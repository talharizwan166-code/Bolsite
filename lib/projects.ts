"use client";

import { createStore, del, entries, get, set, type UseStore } from "idb-keyval";
import { nanoid } from "nanoid";
import { z } from "zod";
import { SiteSchema as SiteSchemaZod } from "@/lib/schema";
import type { SiteSchema } from "@/types/site";

/**
 * Projects saved in the browser's IndexedDB (idb-keyval, no server, no account).
 * Every call is wrapped: if storage is blocked (private mode, disabled cookies, quota) the app keeps working
 * in memory and the functions return empty results / false instead of throwing.
 */

export type Project = { id: string; name: string; site: SiteSchema; createdAt: number; updatedAt: number };

export const ProjectSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  site: SiteSchemaZod,
  createdAt: z.number(),
  updatedAt: z.number(),
});

let store: UseStore | null | undefined;
function db(): UseStore | null {
  if (store !== undefined) return store;
  try {
    store = typeof indexedDB === "undefined" ? null : createStore("bolsite", "projects");
  } catch {
    store = null;
  }
  return store;
}

export const newProjectId = () => `prj_${nanoid(10)}`;

export function makeProject(site: SiteSchema, id = newProjectId()): Project {
  const now = Date.now();
  return { id, name: site.name, site, createdAt: now, updatedAt: now };
}

/** All saved projects, most recently edited first. Invalid records are skipped. */
export async function listProjects(): Promise<Project[]> {
  const s = db();
  if (!s) return [];
  try {
    const all = await entries<string, unknown>(s);
    return all
      .map(([, v]) => ProjectSchema.safeParse(v))
      .filter((r) => r.success)
      .map((r) => r.data as Project)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function getProject(id: string): Promise<Project | null> {
  const s = db();
  if (!s) return null;
  try {
    const parsed = ProjectSchema.safeParse(await get(id, s));
    return parsed.success ? (parsed.data as Project) : null;
  } catch {
    return null;
  }
}

/** Save (insert or replace). Returns false if storage is unavailable. */
export async function saveProject(project: Project): Promise<boolean> {
  const s = db();
  if (!s) return false;
  try {
    await set(project.id, project, s);
    return true;
  } catch {
    return false;
  }
}

export async function deleteProject(id: string): Promise<boolean> {
  const s = db();
  if (!s) return false;
  try {
    await del(id, s);
    return true;
  } catch {
    return false;
  }
}

export async function duplicateProject(project: Project): Promise<Project | null> {
  const name = `${project.name} (copy)`.slice(0, 80);
  const copy = makeProject({ ...project.site, name });
  return (await saveProject(copy)) ? copy : null;
}

/* ------------------------------------------------------------------ */
/* JSON backup                                                         */
/* ------------------------------------------------------------------ */

const FileSchema = z.object({ format: z.literal("bolsite-project"), version: z.literal(1), project: ProjectSchema });

export function projectToJson(project: Project): string {
  return JSON.stringify({ format: "bolsite-project", version: 1, project }, null, 2);
}

/**
 * Parse an exported project file (or a bare SiteSchema). The result always gets a NEW id, so importing
 * never overwrites an existing project. Throws an Error with a readable message if the file is not valid.
 */
export function projectFromJson(text: string): Project {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const file = FileSchema.safeParse(data);
  if (file.success) return { ...(file.data.project as Project), id: newProjectId(), updatedAt: Date.now() };
  const site = SiteSchemaZod.safeParse(data);
  if (site.success) return makeProject(site.data);
  throw new Error("That file is not a BolSite project.");
}

export function slugify(name: string) {
  return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-site";
}

/** Trigger a browser download of text content. */
export function downloadText(filename: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
