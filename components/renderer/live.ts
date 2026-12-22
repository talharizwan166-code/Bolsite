"use client";

import { useContext } from "react";
import { EditorMarksContext, ExportContext, FormEndpointContext } from "./interaction";

/**
 * Where a site is being shown, for its interactive islands (contact form, ordering, booking):
 * - "editor": looks real, never sends anything.
 * - "published": /s/<slug>, talks to BolSite's public API.
 * - "export": the downloaded HTML file, no JavaScript; links to the live page when the project is published.
 * - "static": anything else without a backend (mini previews, unpublished exports).
 */
export type LiveMode = "editor" | "published" | "export" | "static";

/** /api/public/sites/<slug>/submissions → /api/public/sites/<slug>/<rest> */
export function siteApi(submissionsEndpoint: string, rest: string): string {
  return submissionsEndpoint.replace(/\/submissions$/, `/${rest}`);
}

/** /api/public/sites/<slug>/submissions → /s/<slug> (same origin as the endpoint). */
export function livePageUrl(submissionsEndpoint: string): string {
  return submissionsEndpoint.replace(/\/api\/public\/sites\/([^/]+)\/submissions$/, "/s/$1");
}

export function useLiveMode(): { mode: LiveMode; endpoint: string | null } {
  const inEditor = useContext(EditorMarksContext);
  const exporting = useContext(ExportContext);
  const endpoint = useContext(FormEndpointContext);
  if (exporting) return { mode: "export", endpoint };
  if (inEditor) return { mode: "editor", endpoint: null };
  return endpoint ? { mode: "published", endpoint } : { mode: "static", endpoint: null };
}
