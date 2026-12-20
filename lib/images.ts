/**
 * Image URL guard for agent output. Models invent URLs (example.com/cake.jpg) that never load,
 * so every image URL not on a trusted host is replaced with a Picsum seed URL built from its alt text.
 */

/**
 * Responsive sources for Picsum URLs (`…/W/H` at the end): a half-size and the original, so phones download
 * a quarter of the pixels. Other URLs get no srcset.
 */
export function picsumSrcSet(url: string): string | undefined {
  const m = url.match(/^(https:\/\/picsum\.photos\/(?:id\/\d+|seed\/[^/]+))\/(\d+)\/(\d+)$/);
  if (!m) return undefined;
  const [, base, w, h] = m;
  const W = Number(w);
  const H = Number(h);
  return `${base}/${Math.round(W / 2)}/${Math.round(H / 2)} ${Math.round(W / 2)}w, ${url} ${W}w`;
}

export const ALLOWED_IMAGE_HOSTS = ["picsum.photos", "images.unsplash.com"];

/** Keys that hold image URLs in SiteSchema: hero/about `imageUrl`, gallery `images[].url`. Links use `href`. */
const IMAGE_KEYS = new Set(["url", "imageUrl"]);

/** Sibling keys to take a keyword from, best first. */
const TEXT_KEYS = ["alt", "heading", "title", "name"];

const STOP_WORDS = new Set([
  "a", "an", "and", "the", "of", "with", "for", "in", "on", "at", "to", "our", "your", "my", "image", "photo", "picture",
]);

export function isAllowedImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ALLOWED_IMAGE_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}

/** One lowercase ASCII word from text; English head nouns come last ("Strawberry Cream Cake" → "cake"). */
export function imageKeyword(text: string | undefined, fallback = "website"): string {
  const words = (text ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  return words.at(-1) ?? fallback;
}

export function picsumUrl(seed: string): string {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/800/600`;
}

/**
 * Return a copy of `value` (any JSON, e.g. raw tool-call args) with untrusted image URLs replaced.
 * Repeated keywords in one call get a suffix (cake, cake-2) so a gallery doesn't show the same photo twice.
 * Pass `used` to share that de-duplication across several calls.
 */
export function fixImageUrls<T>(value: T, used = new Map<string, number>()): T {
  const seedFor = (keyword: string) => {
    const n = (used.get(keyword) ?? 0) + 1;
    used.set(keyword, n);
    return n === 1 ? keyword : `${keyword}-${n}`;
  };

  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (typeof node !== "object" || node === null) return node;
    const obj = node as Record<string, unknown>;
    const text = TEXT_KEYS.map((k) => obj[k]).find((v): v is string => typeof v === "string" && v.trim() !== "");
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(obj)) {
      out[key] =
        IMAGE_KEYS.has(key) && typeof v === "string" && !isAllowedImageUrl(v) ? picsumUrl(seedFor(imageKeyword(text))) : walk(v);
    }
    return out;
  };

  return walk(value) as T;
}
