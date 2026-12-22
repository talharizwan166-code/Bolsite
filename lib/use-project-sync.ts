"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { localRepo, whenRepoReady, repoFor } from "@/lib/active-repo";
import { startAuthListener, useAuthStore } from "@/lib/auth/use-auth";
import { BLANK_THEME } from "@/lib/blank-site";
import { translate } from "@/lib/i18n";
import type { ProjectRepo } from "@/lib/project-repo";
import { makeProject, type Project } from "@/lib/projects";
import { sampleSite } from "@/lib/sample-site";
import { useEditorStore } from "@/lib/store";
import type { SiteSchema } from "@/types/site";

export const AUTOSAVE_MS = 1000;
/** After a failed cloud save (offline, server error), try again this much later. */
const RETRY_MS = 10_000;

/**
 * - unavailable: this browser blocks storage (local) — work stays in memory.
 * - error: a cloud save failed (offline / server); retried automatically.
 * - conflict: another tab or device saved this project after we loaded it; the user picks Reload or Keep mine.
 */
export type SaveStatus = "loading" | "saved" | "saving" | "unsaved" | "unavailable" | "error" | "conflict";

type ProjectState = {
  project: Project | null;
  status: SaveStatus;
  /** Where the open project lives. */
  repo: ProjectRepo;
  set: (patch: Partial<Pick<ProjectState, "project" | "status" | "repo">>) => void;
};

/** Which project the editor has open, where it is stored, and whether its latest change is saved. */
export const useProjectStore = create<ProjectState>()((set) => ({
  project: null,
  status: "loading",
  repo: localRepo,
  set: (patch) => set(patch),
}));

const blankSite = (): SiteSchema => ({ id: `site_${Date.now().toString(36)}`, name: "Untitled site", theme: BLANK_THEME, sections: [] });

function setUrl(id: string | null) {
  const url = new URL(window.location.href);
  url.searchParams.delete("new");
  if (id) url.searchParams.set("project", id);
  else url.searchParams.delete("project");
  window.history.replaceState(window.history.state, "", url);
}

/* Auto-save timer (module level so switching projects can flush it first). */
let timer: ReturnType<typeof setTimeout> | null = null;
const clearTimer = () => {
  if (timer) clearTimeout(timer);
  timer = null;
};
/** Saves run one at a time: each save's base version is the previous save's result. */
let inflight: Promise<boolean> = Promise.resolve(true);

/** Save the open project now (waits for a save already running). `force` = "Keep mine" after a conflict. */
export function saveNow(opts: { force?: boolean } = {}): Promise<boolean> {
  clearTimer();
  inflight = inflight.then(() => saveOnce(opts));
  return inflight;
}

async function saveOnce({ force }: { force?: boolean }): Promise<boolean> {
  const { project, status, repo, set } = useProjectStore.getState();
  if (!project || status === "unavailable" || (status === "conflict" && !force)) return false;
  const site = useEditorStore.getState().site;
  if (site === project.site && status === "saved") return true;
  set({ status: "saving" });
  const result = await repo.save({ ...project, name: site.name, site }, { force });
  if (useProjectStore.getState().project?.id !== project.id) return result.ok; // switched project meanwhile

  if (result.ok) {
    set({ project: result.project, status: useEditorStore.getState().site === site ? "saved" : "unsaved" });
    return true;
  }
  if (result.reason === "conflict") {
    set({ status: "conflict" });
  } else if (result.reason === "unavailable") {
    set({ status: "unavailable" });
    toast.error(translate("storageBlocked"), { id: "storage" });
  } else {
    set({ status: "error" });
    toast.error(translate(result.reason === "signed-out" ? "cloudSignedOut" : "cloudSaveFailed"), { id: "cloud-save" });
    if (result.reason !== "signed-out" && result.reason !== "not-found") {
      timer = setTimeout(() => void saveNow(), RETRY_MS);
    }
  }
  return false;
}

/** Open a project in the editor (clears undo history: history belongs to a session, not to the saved file). */
function open(project: Project, repo: ProjectRepo, stored: boolean) {
  // Project first, so the site change below is attributed to the project it belongs to.
  useProjectStore.getState().set({ project, repo, status: stored ? "saved" : "unavailable" });
  useEditorStore.getState().resetSite(project.site);
  // Opening is not an edit: cancel the auto-save the site change just scheduled (it would bump "last edited").
  clearTimer();
  useProjectStore.getState().set({ status: stored ? "saved" : "unavailable" });
  setUrl(stored ? project.id : null);
  // Dev-only console/e2e hook, exposed only once a project is open (edits before that would be overwritten):
  //   __bolsite.getState().applyOperations([{ op: "set_theme", args: { primary: "#2563EB" } }])
  if (process.env.NODE_ENV === "development") (window as unknown as { __bolsite: typeof useEditorStore }).__bolsite = useEditorStore;
}

async function createAndOpen(repo: ProjectRepo, site: SiteSchema) {
  const created = await repo.create(site);
  if (created) return open(created, repo, true);
  if (repo.kind === "cloud") toast.error(translate("cloudSaveFailed"), { id: "cloud-save" });
  open(makeProject(site), repo, false);
}

/** Start a brand-new, empty project and open it (the current one is saved first). */
export async function newProject() {
  if (timer) await saveNow();
  await createAndOpen(useProjectStore.getState().repo, blankSite());
}

/** Conflict → "Reload": open the copy that is stored now (this tab's unsaved edits are dropped). */
export async function reloadFromStore() {
  const { project, repo } = useProjectStore.getState();
  if (!project) return;
  const stored = await repo.get(project.id).catch(() => null);
  if (stored) open(stored, repo, true);
  else toast.error(translate("cloudSaveFailed"));
}

/** Conflict → "Keep mine": overwrite the stored copy with this tab's version. */
export const keepMine = () => saveNow({ force: true });

/** Resolves once a project is open (not "loading"). Commands wait for it, so the loading project cannot replace their edits. */
export function projectReady(): Promise<void> {
  if (useProjectStore.getState().status !== "loading") return Promise.resolve();
  return new Promise((resolve) => {
    const off = useProjectStore.subscribe((s) => {
      if (s.status !== "loading") {
        off();
        resolve();
      }
    });
  });
}

/** Concurrent boots share one run (React StrictMode mounts effects twice in development). */
let booting: Promise<void> | null = null;
function boot(): Promise<void> {
  booting ??= whenRepoReady()
    .then(pickProject)
    .finally(() => {
      booting = null;
    });
  return booting;
}

/** Pick the project to open: ?project=id, ?new=1, else the most recent one, else a first project seeded with the sample bakery. */
async function pickProject(repo: ProjectRepo) {
  useProjectStore.getState().set({ repo, status: "loading" });
  const params = new URLSearchParams(window.location.search);
  if (params.get("new")) return createAndOpen(repo, blankSite());
  try {
    const id = params.get("project");
    if (id) {
      const found = await repo.get(id);
      if (found) return open(found, repo, true);
      toast.error(translate(repo.kind === "cloud" ? "projectNotFoundCloud" : "projectNotFound"));
    }
    const [latest] = await repo.list();
    if (latest) return open(latest, repo, true);
  } catch {
    // Cloud unreachable: work on an unsaved copy rather than seeding a duplicate sample project.
    toast.error(translate("cloudLoadFailed"), { id: "cloud-load" });
    return open(makeProject(sampleSite), repo, false);
  }
  await createAndOpen(repo, sampleSite);
}

/** Identity of the signed-in account (or null). A change means the project list belongs to someone else now. */
const authKey = () => {
  const { status, user } = useAuthStore.getState();
  return status === "signed-in" ? (user?.id ?? null) : status === "loading" ? undefined : null;
};

/**
 * Editor ↔ storage: opens the right project on mount, then auto-saves AUTOSAVE_MS after every change.
 * Signed in = Supabase, otherwise IndexedDB. Signing in or out in this or another tab re-opens from the right store.
 */
export function useProjectSync() {
  useEffect(() => {
    startAuthListener();
    void boot();
    let lastAuth = authKey();
    const offAuth = useAuthStore.subscribe(() => {
      const next = authKey();
      if (next === undefined || next === lastAuth) return;
      const wasKnown = lastAuth !== undefined;
      lastAuth = next;
      if (!wasKnown || repoFor(useAuthStore.getState().status) === useProjectStore.getState().repo) return;
      clearTimer();
      setUrl(null);
      void boot();
    });
    const offSite = useEditorStore.subscribe((state, prev) => {
      const { project, status } = useProjectStore.getState();
      if (state.site === prev.site || !project || status === "unavailable" || status === "conflict" || status === "loading") return;
      useProjectStore.getState().set({ status: "unsaved" });
      clearTimer();
      timer = setTimeout(() => void saveNow(), AUTOSAVE_MS);
    });
    // Leaving the page with a pending change: save it right away.
    const onHide = () => {
      if (timer) void saveNow();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      offAuth();
      offSite();
      window.removeEventListener("pagehide", onHide);
      if (timer) void saveNow();
    };
  }, []);
}
