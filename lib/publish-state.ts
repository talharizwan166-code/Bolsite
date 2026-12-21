import type { PublishInfo } from "@/lib/project-schema";
import type { SiteSchema } from "@/types/site";

/**
 * JSON with object keys sorted, so two equal sites compare equal even though Postgres jsonb reorders keys.
 * `undefined` values are dropped like JSON.stringify does.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export type LiveState = "unpublished" | "live" | "changes";

/** Top-bar badge: not published / Live / Changes not published (the editor's site differs from the live snapshot). */
export function liveState(publish: PublishInfo | undefined, site: SiteSchema): LiveState {
  if (!publish?.published) return "unpublished";
  if (!publish.publishedSite) return "changes";
  return canonicalJson(publish.publishedSite) === canonicalJson(site) ? "live" : "changes";
}
