import type { Metadata } from "next";
import { siteFontVariables } from "@/lib/fonts";
import { getPublishedSite } from "@/lib/server/published-site";
import { SITE_URL } from "@/lib/site-url";
import "../../globals.css";

/**
 * Root layout for published sites (/s/<slug>), separate from the BolSite app's layout: no editor providers
 * (theme switcher, toasts, tooltips), so visitors download and run far less JavaScript, and <html> carries
 * the site's own language and direction (lang="ur" dir="rtl" for Urdu sites).
 */
export const instant = false;
export const metadata: Metadata = { metadataBase: new URL(SITE_URL) };

const PLACEHOLDER = "__bolsite_placeholder__";

export default async function PublishedSiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const published = slug === PLACEHOLDER ? null : await getPublishedSite(slug);
  const lang = published?.site.language ?? "en";
  return (
    <html lang={lang} dir={lang === "ur" ? "rtl" : "ltr"} className={`${siteFontVariables} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
