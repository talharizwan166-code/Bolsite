"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { BLANK_THEME } from "@/lib/blank-site";
import { translate } from "@/lib/i18n";
import { getProject, listProjects, makeProject, saveProject, type Project } from "@/lib/projects";
import { sampleSite } from "@/lib/sample-site";
import { useEditorStore } from "@/lib/store";
import type { SiteSchema } from "@/types/site";

export const AUTOSAVE_MS = 1000;

export type SaveStatus = "loading" | "saved" | "saving" | "unsaved" | "unavailable";

type ProjectState = {
  project: Project | null;
  status: SaveStatus;
  set: (patch: Partial<Pick<ProjectState, "project" | "status">>) => void;
};

/** Which project the editor has open, and whether its latest change is saved. */
export const useProjectStore = create<ProjectState>()((set) => ({
  project: null,
  status: "loading",
  set: (patch) => set(patch),
}));

const blankSite = (): SiteSchema => ({ id: `site_${Date.now().toString(36)}`, name: "Untitled site", theme: BLANK_THEME, sections: [] });

function setUrl(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.delete("new");
  url.searchParams.set("project", id);
  window.history.replaceState(window.history.state, "", url);
}

/* Auto-save timer (module level so switching projects can flush it first). */
let timer: ReturnType<typeof setTimeout> | null = null;

/** Save the open project now. Returns false if storage is unavailable. */
export async function saveNow(): Promise<boolean> {
  if (timer) clearTimeout(timer);
  timer = null;
  const { project, status, set } = useProjectStore.getState();
  if (!project || status === "unavailable") return false;
  set({ status: "saving" });
  const site = useEditorStore.getState().site;
  const next: Project = { ...project, name: site.name, site, updatedAt: Date.now() };
  const ok = await saveProject(next);
  if (useProjectStore.getState().project?.id !== project.id) return ok;
  set({ project: next, status: ok ? (useEditorStore.getState().site === site ? "saved" : "unsaved") : "unavailable" });
  if (!ok) toast.error(translate("storageBlocked"), { id: "storage" });
  return ok;
}

/** Open a project in the editor (clears undo history: history belongs to a session, not to the saved file). */
function open(project: Project, stored: boolean) {
  // Project first, so the site change below is attributed to the project it belongs to.
  useProjectStore.getState().set({ project, status: stored ? "saved" : "unavailable" });
  useEditorStore.getState().resetSite(project.site);
  // Opening is not an edit: cancel the auto-save the site change just scheduled (it would bump "last edited").
  if (timer) clearTimeout(timer);
  timer = null;
  useProjectStore.getState().set({ status: stored ? "saved" : "unavailable" });
  if (stored) setUrl(project.id);
}

/** Start a brand-new, empty project and open it (the current one is saved first). */
export async function newProject() {
  if (timer) await saveNow();
  const project = makeProject(blankSite());
  open(project, await saveProject(project));
}

/** Concurrent boots share one run (React StrictMode mounts effects twice in development). */
let booting: Promise<void> | null = null;
function boot(): Promise<void> {
  booting ??= pickProject().finally(() => {
    booting = null;
  });
  return booting;
}

/** Pick the project to open: ?project=id, ?new=1, else the most recent one, else a first project seeded with the sample bakery. */
async function pickProject() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("new")) return newProject();
  const id = params.get("project");
  if (id) {
    const found = await getProject(id);
    if (found) return open(found, true);
    toast.error(translate("projectNotFound"));
  }
  const [latest] = await listProjects();
  if (latest) return open(latest, true);
  const first = makeProject(sampleSite);
  open(first, await saveProject(first));
}

/**
 * Editor ↔ IndexedDB: opens the right project on mount, then auto-saves AUTOSAVE_MS after every change.
 * If storage is blocked the editor keeps working in memory and the top bar says so.
 */
export function useProjectSync() {
  useEffect(() => {
    void boot();
    const unsubscribe = useEditorStore.subscribe((state, prev) => {
      const { project, status } = useProjectStore.getState();
      if (state.site === prev.site || !project || status === "unavailable") return;
      useProjectStore.getState().set({ status: "unsaved" });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void saveNow(), AUTOSAVE_MS);
    });
    // Leaving the page with a pending change: save it right away.
    const onHide = () => {
      if (timer) void saveNow();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", onHide);
      if (timer) void saveNow();
    };
  }, []);
}
