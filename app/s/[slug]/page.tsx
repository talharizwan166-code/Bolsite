import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { siteText, type SiteText } from "@/components/renderer/site-words";
import { preconnect, preload } from "react-dom";
import { picsumSrcSet } from "@/lib/images";
import type { SiteSchema as Site } from "@/types/site";
import { PublishedMarks } from "@/components/renderer/PublishedMarks";
import { StaticSite } from "@/components/renderer/StaticSite";
import { ViewBeacon } from "@/components/renderer/ViewBeacon";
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

export default async function PublishedSitePage({ params, searchParams }: Props & { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const published = await load(slug);
  if (!published) notFound();
  preloadHero(published.site);
  return (
    <main className="flex flex-1 flex-col">
      {/* After a form post without JavaScript (?sent=1 / ?sent=0&error=…). Only this part reads the URL query. */}
      <Suspense fallback={null}>
        <SentNotice searchParams={searchParams} text={siteText(published.site.language ?? "en")} />
      </Suspense>
      {/* Server-rendered: only the small client islands (typing text, contact form) hydrate. */}
      <PublishedMarks formEndpoint={`/api/public/sites/${slug}/submissions`}>
        <StaticSite site={published.site} className="flex-1" />
      </PublishedMarks>
      <ViewBeacon slug={slug} />
    </main>
  );
}

const ERROR_WORDS: Record<string, keyof SiteText> = {
  invalid: "errorInvalid",
  emailOrPhone: "errorEmailOrPhone",
  rateLimited: "errorRateLimited",
  notPublished: "errorNotPublished",
  server: "errorServer",
};

async function SentNotice({ searchParams, text }: { searchParams: Promise<Record<string, string | string[] | undefined>>; text: SiteText }) {
  const query = await searchParams;
  if (query.sent !== "1" && query.sent !== "0") return null;
  const ok = query.sent === "1";
  const message = ok ? text.sent : text[ERROR_WORDS[String(query.error)] ?? "errorServer"];
  return (
    <p
      role={ok ? "status" : "alert"}
      data-testid="sent-notice"
      className="sticky top-0 z-30 px-4 py-3 text-center text-sm font-medium"
      style={{ background: ok ? "#065f46" : "#991b1b", color: "#ffffff" }}
    >
      {message}
    </p>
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
