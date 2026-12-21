"use client";

import type { PublishInfo } from "@/lib/project-schema";
import type { SlugAvailability } from "@/lib/slug";
import { useProjectStore } from "@/lib/use-project-sync";

/** Browser side of publishing: /api/slugs and /api/projects/[id]/publish. */

export type { SlugAvailability };

export async function checkSlugRemote(slug: string, projectId: string, signal?: AbortSignal): Promise<SlugAvailability | null> {
  try {
    const res = await fetch(`/api/slugs/${encodeURIComponent(slug)}?project=${encodeURIComponent(projectId)}`, { signal });
    if (!res.ok) return null;
    return (await res.json()) as SlugAvailability;
  } catch {
    return null;
  }
}

type Outcome = { ok: true } | { ok: false; message: string; reason?: string };

/** Store the new publish state on the open project (without touching updatedAt: publishing is not an edit). */
function setPublish(projectId: string, publish: PublishInfo) {
  const { project, set } = useProjectStore.getState();
  if (project?.id === projectId) set({ project: { ...project, publish } });
}

export async function publishRemote(projectId: string, slug: string): Promise<Outcome> {
  try {
    const res = await fetch(`/api/projects/${projectId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    });
    const json = (await res.json().catch(() => ({}))) as { publish?: PublishInfo; error?: string; reason?: string };
    if (!res.ok || !json.publish) return { ok: false, message: json.error ?? `HTTP ${res.status}`, reason: json.reason };
    setPublish(projectId, json.publish);
    return { ok: true };
  } catch {
    return { ok: false, message: "Network error" };
  }
}

export async function unpublishRemote(projectId: string): Promise<Outcome> {
  try {
    const res = await fetch(`/api/projects/${projectId}/publish`, { method: "DELETE" });
    const json = (await res.json().catch(() => ({}))) as { slug?: string | null; error?: string };
    if (!res.ok) return { ok: false, message: json.error ?? `HTTP ${res.status}` };
    setPublish(projectId, { slug: json.slug ?? null, published: false, publishedAt: null, publishedSite: null });
    return { ok: true };
  } catch {
    return { ok: false, message: "Network error" };
  }
}

export const publicUrl = (slug: string) => `${window.location.origin}/s/${slug}`;
