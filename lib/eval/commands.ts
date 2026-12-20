import { luminance } from "@/lib/color";
import type { AgentAction } from "@/lib/tools";
import type { SiteSchema } from "@/types/site";

/**
 * Test-command format used by tests/commands.md and the live eval (scripts/eval-commands.live.ts).
 *
 * Each table row: | id | lang | command | context | expected |
 *   context:  `last=<sectionId>` (focus) and/or `site=urdu` (site language), comma separated, or empty
 *   expected: one or more op patterns separated by `;` (all must be found, any order, extra ops allowed).
 *             Whole alternatives are separated by `||`.
 *   pattern:  op(sectionId){key=value, other=value}*N   (sectionId, {…} and *N are optional; *N = at least N matching ops)
 *             keys may be dotted (props.items) and `key#=4` checks an array length.
 *   value:    `*` present · `~text` contains (case-insensitive) · `hue:blue` · `dark` / `light` · `urdu` (Urdu script) · `null` ·
 *             `darker` / `lighter` than the same theme value of the starting site · otherwise exact (case-insensitive)
 */

export type CommandCase = {
  id: string;
  lang: string;
  command: string;
  lastEditedSectionId?: string;
  siteLanguage?: string;
  expected: string;
};

export function parseCommandsMd(md: string): CommandCase[] {
  const cases: CommandCase[] = [];
  for (const line of md.split(/\r?\n/)) {
    // Split on unescaped pipes; "\|" inside a cell (e.g. "a \|\| b") is a literal pipe.
    const cells = line
      .trim()
      .match(/^\|(.+)\|$/)?.[1]
      .split(/(?<!\\)\|/)
      .map((c) => c.trim().replaceAll("\\|", "|"));
    if (!cells || cells.length < 5) continue;
    const [id, lang, command, context, expected] = cells;
    if (!/^[A-Za-z]*\d+$/.test(id)) continue; // header / separator rows
    const ctx = Object.fromEntries(
      context
        .split(",")
        .map((p) => p.trim().split("="))
        .filter((kv) => kv.length === 2)
        .map(([k, v]) => [k.trim(), v.trim()]),
    );
    cases.push({
      id,
      lang,
      command: command.replace(/^[“"]|[”"]$/g, ""),
      lastEditedSectionId: ctx.last,
      siteLanguage: ctx.site,
      expected: expected.replace(/^`|`$/g, ""),
    });
  }
  return cases;
}

type Pattern = { op: string; sectionId?: string; count: number; checks: { path: string; length: boolean; value: string }[] };

export function parsePattern(src: string): Pattern {
  const m = src.trim().match(/^(\w+)(?:\(([^)]*)\))?(?:\{(.*)\})?(?:\*(\d+))?$/);
  if (!m) throw new Error(`Bad pattern: ${src}`);
  const checks = (m[3] ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const i = c.indexOf("=");
      const rawKey = c.slice(0, i).trim();
      const length = rawKey.endsWith("#");
      return { path: length ? rawKey.slice(0, -1) : rawKey, length, value: c.slice(i + 1).trim() };
    });
  return { op: m[1], sectionId: m[2]?.trim() || undefined, count: m[4] ? Number(m[4]) : 1, checks };
}

const HUES: Record<string, [number, number][]> = {
  red: [[345, 360], [0, 15]],
  orange: [[15, 45]],
  yellow: [[45, 70]],
  green: [[70, 170]],
  teal: [[160, 200]],
  blue: [[190, 255]],
  purple: [[255, 300]],
  pink: [[300, 350]],
};

export function hue(hex: string): number {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const raw = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (raw * 60 + 360) % 360;
}

const isHex = (v: unknown): v is string => typeof v === "string" && /^#(?:[0-9a-f]{3}){1,2}$/i.test(v);

function get(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

function valueMatches(actual: unknown, want: string, baseline: unknown): boolean {
  if (want === "null") return actual === null;
  if (actual === undefined || actual === null) return false;
  if (want === "urdu") return typeof actual === "string" && /[\u0600-\u06FF]/.test(actual);
  if (want === "*") return true;
  if (want.startsWith("~")) return String(actual).toLowerCase().includes(want.slice(1).toLowerCase());
  if (want.startsWith("hue:")) return isHex(actual) && (HUES[want.slice(4)] ?? []).some(([a, b]) => hue(actual) >= a && hue(actual) <= b);
  if (want === "dark") return isHex(actual) && luminance(actual) < 0.2;
  if (want === "light") return isHex(actual) && luminance(actual) > 0.6;
  if (want === "darker") return isHex(actual) && isHex(baseline) && luminance(actual) < luminance(baseline) - 0.02;
  if (want === "lighter") return isHex(actual) && isHex(baseline) && luminance(actual) > luminance(baseline) + 0.02;
  return String(actual).toLowerCase() === want.toLowerCase();
}

function actionMatches(action: AgentAction, p: Pattern, site: SiteSchema): boolean {
  if (action.op !== p.op) return false;
  const args = "args" in action ? (action.args as Record<string, unknown>) : {};
  if (p.sectionId && args.sectionId !== p.sectionId) return false;
  return p.checks.every((c) => {
    // Bare keys look in args, then args.props / args.style / args.value, so `{headingSize=lg}` just works.
    const candidates = [c.path, `props.${c.path}`, `style.${c.path}`, `value.${c.path}`];
    const actual = candidates.map((path) => get(args, path)).find((v) => v !== undefined);
    if (c.length) return Array.isArray(actual) && actual.length === Number(c.value);
    return valueMatches(actual, c.value, action.op === "set_theme" ? get(site.theme, c.path) : undefined);
  });
}

/** Does this list of actions satisfy the expected spec? Returns a short reason when it does not. */
export function matchExpected(expected: string, actions: readonly AgentAction[], site: SiteSchema): { pass: boolean; reason?: string } {
  const alternatives = expected.split("||").map((alt) => alt.split(";").map((s) => s.trim()).filter(Boolean).map(parsePattern));
  for (const patterns of alternatives) {
    const missing = patterns.filter((p) => actions.filter((a) => actionMatches(a, p, site)).length < p.count);
    if (!missing.length) return { pass: true };
    if (alternatives.length === 1) return { pass: false, reason: `missing ${missing.map((m) => m.op).join(", ")}` };
  }
  return { pass: false, reason: "no alternative matched" };
}

/** Short readable form of what the agent returned, for the results table. */
export function describeActions(actions: readonly AgentAction[]): string {
  return actions
    .map((a) => {
      if (!("args" in a)) return a.op;
      const args = a.args as Record<string, unknown>;
      const { sectionId, ...rest } = args;
      const body = JSON.stringify(rest);
      return `${a.op}${sectionId ? `(${String(sectionId)})` : ""}${body === "{}" ? "" : body.length > 90 ? `${body.slice(0, 90)}…` : body}`;
    })
    .join("; ");
}
