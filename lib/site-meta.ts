import type { SiteSchema } from "@/types/site";

/** Shared by the HTML export and published pages (/s/[slug]). */

/** One line for search results and link previews: hero subheading, else about text, else the site name. */
export function siteDescription(site: SiteSchema): string {
  const hero = site.sections.find((s) => s.type === "hero" && !s.hidden);
  const about = site.sections.find((s) => s.type === "about" && !s.hidden);
  const text = (hero?.props as { subheading?: string } | undefined)?.subheading || (about?.props as { text?: string } | undefined)?.text || site.name;
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

/** A small dot in the theme colour, inline, so the page needs no favicon file. */
export function faviconDataUrl(color: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><circle cx='8' cy='8' r='7' fill='${color}'/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
