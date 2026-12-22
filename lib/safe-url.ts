/**
 * Links and images in a site come from the AI, imported .json files or the owner, and published sites are served
 * from BolSite's own domain (/s/<slug>). A `javascript:` (or `data:`, `vbscript:`) link there would run script as
 * BolSite for whoever clicks it, so only these are allowed:
 * - links: http(s), mailto:, tel:, sms:, WhatsApp, same-page anchors (#menu) and site-relative paths (/s/x)
 * - images: https only
 */

const LINK_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:", "sms:", "whatsapp:"]);

export function isSafeHref(href: string): boolean {
  // Browsers ignore tabs/newlines/control characters inside a scheme ("java\tscript:"), so strip them first.
  const value = href.replace(/[\u0000-\u0020\u007f]/g, "");
  if (value === "") return false;
  if (value.startsWith("#")) return true;
  if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) return true;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1];
  if (!scheme) return /^[\w-]+(\.[\w-]+)*(\/|$|\?|#)/.test(value) && !value.includes(":"); // "about.html", "menu"
  return LINK_SCHEMES.has(`${scheme.toLowerCase()}:`);
}

/** The href to render: the original when safe, otherwise "#" (the link stays, harmless). */
export function safeHref(href: string | undefined): string {
  return href && isSafeHref(href) ? href : "#";
}

export function isSafeImageUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
