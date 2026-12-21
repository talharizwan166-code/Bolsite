import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { preconnect, preload } from "react-dom";
import { picsumSrcSet } from "@/lib/images";
import type { SiteSchema as Site } from "@/types/site";
import { PublishedMarks } from "@/components/renderer/PublishedMarks";
import { StaticSite } from "@/components/renderer/StaticSite";
import { getPublishedSite } from "@/lib/server/published-site";
import { faviconDataUrl, siteDescription } from "@/lib/site-meta";

/**
 * A published BolSite site: /s/<slug>. Server-rendered from the published snapshot (not the editor draft),
 * cached per slug with `use cache` (lib/server/published-site.ts) and refreshed when the owner publishes,
 * updates or unpublishes. Unknown or unpublished slugs are a 404.
 *
 * Cache Components needs at least one sample param; the placeholder renders the 404 without a database call.
 * Pages for real slugs are rendered on their first visit and then served from the cache.
 */

/**
 * Published sites are opened from outside (shared links), not by in-app navigation, and their content depends
 * on the slug from the very top (metadata, theme colour, lang). So the route is allowed to block on the cached
 * read instead of streaming a generic shell. proxy.ts answers unknown slugs with a real 404 status first.
 */
export const instant = false;

const PLACEHOLDER = "__bolsite_placeholder__";
type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return [{ slug: PLACEHOLDER }];
}

const load = (slug: string) => (slug === PLACEHOLDER ? null : getPublishedSite(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const published = await load(slug);
  if (!published) return { title: "Site not found", robots: { index: false } };
  const { site } = published;
  const description = siteDescription(site);
  return {
    title: { absolute: site.name },
    description,
    applicationName: site.name,
    authors: [],
    generator: "BolSite",
    alternates: { canonical: `/s/${slug}` },
    icons: { icon: faviconDataUrl(site.theme.primary) },
    openGraph: {
      type: "website",
      siteName: site.name,
      title: site.name,
      description,
      locale: site.language === "ur" ? "ur_PK" : "en",
      url: `/s/${slug}`,
    },
    twitter: { card: "summary_large_image", title: site.name, description },
  };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { slug } = await params;
  const published = await load(slug);
  return { themeColor: published?.site.theme.primary ?? "#ffffff" };
}

export default async function PublishedSitePage({ params }: Props) {
  const { slug } = await params;
  const published = await load(slug);
  if (!published) notFound();
  preloadHero(published.site);
  // lang/dir are on the site root (SiteRenderer), so Urdu sites read right-to-left with Urdu fonts.
  return (
    <main className="flex flex-1 flex-col">
      {/* Server-rendered: only the small client islands (typing text, contact form) hydrate. */}
      <PublishedMarks>
        <StaticSite site={published.site} className="flex-1" />
      </PublishedMarks>
    </main>
  );
}

/** Start the hero image (usually the Largest Contentful Paint) before the CSS and JS. */
function preloadHero(site: Site) {
  const hero = site.sections.find((s) => s.type === "hero" && !s.hidden);
  const url = (hero?.props as { imageUrl?: string } | undefined)?.imageUrl;
  if (!url) return;
  if (url.startsWith("https://picsum.photos/")) {
    preconnect("https://picsum.photos");
    preconnect("https://fastly.picsum.photos"); // picsum redirects to its CDN
  }
  const srcSet = picsumSrcSet(url);
  preload(url, { as: "image", fetchPriority: "high", imageSrcSet: srcSet, imageSizes: srcSet ? "(max-width: 768px) 100vw, 50vw" : undefined });
}
