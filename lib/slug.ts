/**
 * Public site addresses: /s/<slug>. Lowercase letters, numbers and single dashes, 3-40 characters,
 * not starting or ending with a dash. The database enforces the same format (0003_projects.sql).
 */

export const SLUG_MIN = 3;
export const SLUG_MAX = 40;

/** Words that look like BolSite's own pages or could mislead visitors. */
export const RESERVED_SLUGS = new Set([
  "admin", "api", "app", "auth", "login", "logout", "signin", "signup", "register", "s", "editor", "projects",
  "inbox", "settings", "account", "dashboard", "privacy", "terms", "help", "support", "about", "bolsite",
  "www", "mail", "email", "static", "assets", "public", "null", "undefined", "new", "edit", "publish",
]);

export type SlugProblem = "short" | "long" | "format" | "reserved";
export type SlugCheck = { ok: true } | { ok: false; reason: SlugProblem };
/** Answer of GET /api/slugs/[slug]. */
export type SlugAvailability = { available: true } | { available: false; reason: SlugProblem | "taken" };

export function checkSlug(slug: string): SlugCheck {
  if (slug.length < SLUG_MIN) return { ok: false, reason: "short" };
  if (slug.length > SLUG_MAX) return { ok: false, reason: "long" };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return { ok: false, reason: "format" };
  if (RESERVED_SLUGS.has(slug)) return { ok: false, reason: "reserved" };
  return { ok: true };
}

/** Make a typed value slug-like while the user types (lowercase, spaces → dashes, drop other characters). */
export function normalizeSlugInput(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, SLUG_MAX);
}

/** A first suggestion from the site name ("Sugar & Crumb Bakery" → "sugar-and-crumb-bakery"). */
export function suggestSlug(name: string): string {
  let slug = normalizeSlugInput(name).replace(/^-+|-+$/g, "");
  if (slug.length > SLUG_MAX) slug = slug.slice(0, SLUG_MAX).replace(/-+$/, "");
  if (checkSlug(slug).ok) return slug;
  // Urdu-only names, very short names or reserved words: a neutral default the user can change.
  const base = slug.length >= SLUG_MIN && !RESERVED_SLUGS.has(slug) ? slug : "my-site";
  return checkSlug(base).ok ? base : `${base.slice(0, SLUG_MAX - 5)}-site`;
}
