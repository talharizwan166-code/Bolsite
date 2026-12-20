/** Expand #abc → #aabbcc and return [r, g, b] in 0–255. */
export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function toHex([r, g, b]: number[]): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/**
 * The colour `fg`, darkened (on light backgrounds) or lightened (on dark ones) just enough to reach `min`
 * contrast against `bg`. Used for theme colours shown as small text, so brand colours stay readable (WCAG AA).
 */
export function ensureContrast(fg: string, bg: string, min = 4.5): string {
  if (contrastRatio(fg, bg) >= min) return fg;
  const target = luminance(bg) > 0.18 ? [0, 0, 0] : [255, 255, 255];
  const from = hexToRgb(fg);
  for (let t = 0.05; t <= 1; t += 0.05) {
    const mixed = toHex(from.map((v, i) => v + (target[i] - v) * t));
    if (contrastRatio(mixed, bg) >= min) return mixed;
  }
  return toHex(target);
}

/** Pick black-ish or white text, whichever reads better on the given background. */
export function readableOn(bg: string): string {
  return contrastRatio(bg, "#ffffff") >= contrastRatio(bg, "#111111") ? "#ffffff" : "#111111";
}
