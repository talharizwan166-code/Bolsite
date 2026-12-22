"use client";

import { useEffect } from "react";

/** Slugs already counted in this page load (module state survives React re-running effects, e.g. StrictMode). */
const sent = new Set<string>();

/**
 * Counts one page view of a published site: a tiny sendBeacon with only the referrer. No cookies, no storage,
 * nothing read from the device. At most once per page load. Renders nothing.
 */
export function ViewBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    if (sent.has(slug)) return;
    sent.add(slug);
    try {
      const body = new Blob([JSON.stringify({ r: document.referrer })], { type: "text/plain" });
      navigator.sendBeacon?.(`/api/public/sites/${encodeURIComponent(slug)}/view`, body);
    } catch {
      // Stats are best-effort.
    }
  }, [slug]);
  return null;
}
