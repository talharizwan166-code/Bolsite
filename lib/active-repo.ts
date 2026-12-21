"use client";

import { useAuthStore, type AuthStatus } from "@/lib/auth/use-auth";
import { createCloudRepo, createLocalRepo, type ProjectRepo } from "@/lib/project-repo";
import { getSupabaseBrowser } from "@/lib/supabase/client";

export const localRepo: ProjectRepo = createLocalRepo();
let cloudRepo: ProjectRepo | null = null;

/** Signed in → Supabase; logged out or local-only mode → this browser's IndexedDB. */
export function repoFor(status: AuthStatus): ProjectRepo {
  if (status !== "signed-in") return localRepo;
  const supabase = getSupabaseBrowser();
  if (!supabase) return localRepo;
  cloudRepo ??= createCloudRepo({ supabase });
  return cloudRepo;
}

/** Resolves once the auth state is known (not "loading"), with the matching repo. */
export function whenRepoReady(): Promise<ProjectRepo> {
  const { status } = useAuthStore.getState();
  if (status !== "loading") return Promise.resolve(repoFor(status));
  return new Promise((resolve) => {
    const unsubscribe = useAuthStore.subscribe((s) => {
      if (s.status === "loading") return;
      unsubscribe();
      resolve(repoFor(s.status));
    });
  });
}
