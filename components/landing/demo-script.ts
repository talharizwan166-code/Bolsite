import { sampleSite } from "@/lib/sample-site";
import type { SectionOf, SiteSchema } from "@/types/site";

/**
 * The landing page demo: a scripted session of the editor building a bakery site.
 * Each step is a spoken command and the site it produces; the real SiteRenderer animates between them.
 */

export type DemoStep = { command: string; lang: "EN" | "UR"; site: SiteSchema; holdMs: number };

const nav = sampleSite.sections[0];
const hero = sampleSite.sections[1] as SectionOf<"hero">;
const menu = sampleSite.sections[2] as SectionOf<"menu">;
const menuShort: SectionOf<"menu"> = { ...menu, props: { ...menu.props, items: menu.props.items.slice(0, 4) } };

const base: SiteSchema = { ...sampleSite, sections: [] };
const built: SiteSchema = { ...sampleSite, sections: [nav, { ...hero, props: { ...hero.props, headingSize: "lg" } }, menuShort] };
const bigger: SiteSchema = { ...built, sections: [nav, { ...hero, props: { ...hero.props, headingSize: "2xl" } }, menuShort] };
const blue: SiteSchema = {
  ...bigger,
  theme: { ...bigger.theme, primary: "#2563EB", secondary: "#BFDBFE", background: "#F8FAFC", text: "#0F172A" },
};
const renamed: SiteSchema = {
  ...blue,
  sections: [nav, { ...hero, props: { ...hero.props, headingSize: "2xl", heading: "Fresh bakes, every morning" } }, menuShort],
};

export const DEMO_START = base;

export const DEMO_STEPS: DemoStep[] = [
  { command: "Make a website for a bakery with a pink theme", lang: "EN", site: built, holdMs: 3200 },
  { command: "Make the heading bigger", lang: "EN", site: bigger, holdMs: 2400 },
  { command: "Rang neela kar do", lang: "UR", site: blue, holdMs: 2400 },
  { command: "Heading ko “Fresh bakes, every morning” karo", lang: "UR", site: renamed, holdMs: 3200 },
];
