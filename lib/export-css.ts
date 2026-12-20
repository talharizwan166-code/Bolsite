/**
 * Pick the CSS an exported page needs out of the editor's own (Tailwind-compiled) stylesheets: only the rules
 * whose selectors match an element in the exported markup, keeping @layer / @media / @container wrappers in
 * their original order so the cascade is unchanged. Browser-only (CSSOM + DOMParser).
 */

/** Pseudo-classes/elements that depend on interaction or generated content: strip them before matching. */
const DYNAMIC_PSEUDO =
  /::?(?:hover|focus-visible|focus-within|focus|active|visited|target|checked|disabled|enabled|placeholder|before|after|marker|selection|first-line|first-letter|backdrop|file-selector-button|-webkit-[\w-]+|-moz-[\w-]+|placeholder-shown|autofill|open|popover-open|user-invalid|invalid|valid|empty|indeterminate|default|required|optional|read-only|read-write|in-range|out-of-range|defined)(?:\([^()]*\))?/g;

/** A selector reduced to its static structure, e.g. ".a:hover > .b::after" → ".a > .b". */
export function staticSelector(selector: string): string {
  const stripped = selector.replace(DYNAMIC_PSEUDO, "").trim();
  if (!stripped) return "*"; // e.g. "::selection" alone
  return /[>+~]$/.test(stripped) ? `${stripped} *` : stripped;
}

function selectorMatches(doc: Document, selectorText: string): boolean {
  for (const part of selectorText.split(/,(?![^(]*\))/)) {
    const sel = staticSelector(part);
    try {
      if (doc.querySelector(sel)) return true;
    } catch {
      return true; // a selector the parser does not understand: keep it rather than risk a broken page
    }
  }
  return false;
}

/** Serialize the rules (recursively) that apply to `doc`. */
function collect(rules: CSSRuleList, doc: Document): string {
  let out = "";
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      if (selectorMatches(doc, rule.selectorText)) out += rule.cssText + "\n";
    } else if (
      rule instanceof CSSMediaRule ||
      rule instanceof CSSSupportsRule ||
      (typeof CSSContainerRule !== "undefined" && rule instanceof CSSContainerRule) ||
      (typeof CSSLayerBlockRule !== "undefined" && rule instanceof CSSLayerBlockRule)
    ) {
      const inner = collect((rule as CSSGroupingRule).cssRules, doc);
      if (inner) out += `${rule.cssText.slice(0, rule.cssText.indexOf("{")).trim()} {\n${inner}}\n`;
    } else if (typeof CSSLayerStatementRule !== "undefined" && rule instanceof CSSLayerStatementRule) {
      out += rule.cssText + "\n"; // "@layer theme, base, components, utilities;" keeps layer order
    } else if (rule instanceof CSSKeyframesRule || (typeof CSSPropertyRule !== "undefined" && rule instanceof CSSPropertyRule)) {
      out += rule.cssText + "\n";
    }
    // @font-face / @import are skipped: exported pages load their fonts from Google Fonts instead.
  }
  return out;
}

/** CSS for `markup`, taken from every same-origin stylesheet currently loaded in the page. */
export function extractCss(markup: string, sheets: StyleSheetList = document.styleSheets): string {
  const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${markup}</body></html>`, "text/html");
  let css = "";
  for (const sheet of Array.from(sheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules; // cross-origin sheets throw: skip them
    } catch {
      continue;
    }
    css += collect(rules, doc);
  }
  return pruneUnused(css);
}

/** The text of an at-rule block starting at `start` (balanced braces), or null. */
function blockAt(css: string, start: number): string | null {
  const open = css.indexOf("{", start);
  if (open === -1) return null;
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  return null;
}

/**
 * Drop @property registrations and @keyframes nothing in the CSS uses (Tailwind registers ~90 --tw-* properties;
 * an exported page typically needs a handful). Repeats until stable, since removing one can free another.
 */
export function pruneUnused(input: string): string {
  let css = input;
  for (let pass = 0; pass < 3; pass++) {
    const before = css.length;
    for (const m of [...css.matchAll(/@(property|keyframes)\s+([\w-]+)/g)]) {
      const block = blockAt(css, css.indexOf(m[0]));
      if (!block) continue;
      const rest = css.replace(block, "");
      const used = m[1] === "property" ? rest.includes(`var(${m[2]}`) || new RegExp(`transition[^;{}]*${m[2]}\\b`).test(rest) : new RegExp(`animation[^;{}]*\\b${m[2]}\\b`).test(rest);
      if (!used) css = rest;
    }
    if (css.length === before) break;
  }
  return css.replace(/\n{3,}/g, "\n\n");
}
