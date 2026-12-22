import { picsumSrcSet } from "@/lib/images";
import { faviconDataUrl, siteDescription as description } from "@/lib/site-meta";
import type { FontKey, SiteSchema } from "@/types/site";

/**
 * Export a site as ONE static HTML file: the same section components rendered with renderToStaticMarkup,
 * only the CSS that markup uses (lib/export-css.ts), Google Fonts links, and no React runtime.
 * The file opens by double-click (everything is inline; images and fonts load over https).
 */

const GOOGLE_FONT: Record<FontKey | "nastaliq" | "naskh", { family: string; query: string }> = {
  inter: { family: "Inter", query: "Inter:wght@400;500;600;700;800" },
  poppins: { family: "Poppins", query: "Poppins:wght@400;500;600;700;800" },
  playfair: { family: "Playfair Display", query: "Playfair+Display:wght@400;600;700;800" },
  nunito: { family: "Nunito", query: "Nunito:wght@400;600;700;800" },
  "roboto-mono": { family: "Roboto Mono", query: "Roboto+Mono:wght@400;500;700" },
  nastaliq: { family: "Noto Nastaliq Urdu", query: "Noto+Nastaliq+Urdu:wght@400;700" },
  naskh: { family: "Noto Naskh Arabic", query: "Noto+Naskh+Arabic:wght@400;600;700" },
};

/** The editor loads fonts through next/font CSS variables; the export maps the same variables to Google Fonts. */
const FONT_VARS = `:root{${(
  [
    ["inter", "inter"],
    ["poppins", "poppins"],
    ["playfair", "playfair"],
    ["nunito", "nunito"],
    ["roboto-mono", "roboto-mono"],
    ["nastaliq", "nastaliq"],
    ["naskh", "naskh"],
  ] as const
)
  .map(([v, k]) => `--font-site-${v}:"${GOOGLE_FONT[k].family}"`)
  .join(";")}}`;

const BASE_CSS = "html,body{margin:0;padding:0}body{-webkit-font-smoothing:antialiased}img{max-width:100%}";

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Editor-only attributes (data-section-id, data-field…) are not part of the published site. */
export function cleanMarkup(markup: string): string {
  return markup.replace(/\s(?:data-[\w-]+|inert)(?:="[^"]*")?/g, "");
}

export function googleFontsUrl(site: SiteSchema): string {
  const keys = site.language === "ur" ? (["nastaliq", "naskh"] as const) : [site.theme.font];
  return `https://fonts.googleapis.com/css2?${keys.map((k) => `family=${GOOGLE_FONT[k].query}`).join("&")}&display=swap`;
}


/** Preload the above-the-fold hero image so the browser fetches it before parsing the CSS (faster LCP). */
function heroPreload(site: SiteSchema): string {
  const hero = site.sections.find((s) => s.type === "hero" && !s.hidden);
  const url = (hero?.props as { imageUrl?: string } | undefined)?.imageUrl;
  if (!url) return "";
  const srcset = picsumSrcSet(url);
  // Picsum answers with a redirect to its CDN: open both connections early.
  const preconnect = url.startsWith("https://picsum.photos/")
    ? `<link rel="preconnect" href="https://picsum.photos">\n<link rel="preconnect" href="https://fastly.picsum.photos">\n`
    : "";
  return `${preconnect}<link rel="preload" as="image" href="${escapeHtml(url)}"${srcset ? ` imagesrcset="${escapeHtml(srcset)}" imagesizes="(max-width: 768px) 100vw, 50vw"` : ""} fetchpriority="high">\n`;
}


/** Assemble the final document (pure: unit-testable without a browser). */
export function documentHtml({ site, body, css }: { site: SiteSchema; body: string; css: string }): string {
  const lang = site.language ?? "en";
  const fonts = googleFontsUrl(site);
  return `<!doctype html>
<html lang="${lang}" dir="${lang === "ur" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(site.name)}</title>
<meta name="description" content="${escapeHtml(description(site))}">
<meta name="theme-color" content="${site.theme.primary}">
<meta name="generator" content="BolSite">
<link rel="icon" href="${faviconDataUrl(site.theme.primary)}">
${heroPreload(site)}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fonts}" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="${fonts}"></noscript>
<style>
${FONT_VARS}
${BASE_CSS}
${css}
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

/** Render the site to a complete HTML file. Browser-only: it reads the editor's loaded stylesheets. */
/**
 * `formEndpoint`: for a PUBLISHED project, the absolute URL of its live submissions API, so the exported page's
 * contact form really sends (as a plain form post; the file has no JavaScript). Otherwise the form uses mailto:.
 */
export async function buildExportHtml(site: SiteSchema, { formEndpoint = null }: { formEndpoint?: string | null } = {}): Promise<string> {
  const [{ renderToStaticMarkup }, { createElement }, { SiteRenderer }, { extractCss }] = await Promise.all([
    import("react-dom/server"),
    import("react"),
    import("@/components/renderer/SiteRenderer"),
    import("@/lib/export-css"),
  ]);
  // editorMarks false = rendered as a real site (no editor attributes; the form is a working form, not the editor's dummy).
  const body = cleanMarkup(renderToStaticMarkup(createElement(SiteRenderer, { site, animated: false, editorMarks: false, formEndpoint, staticExport: true })));
  return documentHtml({ site, body, css: extractCss(body) });
}
