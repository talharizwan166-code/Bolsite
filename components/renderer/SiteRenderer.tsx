"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useContext, useMemo, type ComponentType } from "react";
import type { Section, SectionStyle, SiteSchema } from "@/types/site";
import { cn } from "@/lib/utils";
import { PADDING_CLASS, themeToCssVars } from "@/lib/theme";
import { NavbarSection } from "./sections/NavbarSection";
import { HeroSection } from "./sections/HeroSection";
import { FeaturesSection } from "./sections/FeaturesSection";
import { MenuSection } from "./sections/MenuSection";
import { GallerySection } from "./sections/GallerySection";
import { TestimonialsSection } from "./sections/TestimonialsSection";
import { AboutSection } from "./sections/AboutSection";
import { ContactSection } from "./sections/ContactSection";
import { FooterSection } from "./sections/FooterSection";
import { ChangeFlash } from "./ChangeFlash";
import { SiteLanguageContext, siteText } from "./site-text";
import { EditorMarksContext, InteractionContext, SectionIdContext, type Interaction } from "./interaction";

type SectionComponent = ComponentType<{ props: never; style: SectionStyle }>;

/** Section type → renderer component. Adding a section type = add a schema + a line here. */
const SECTION_COMPONENTS: Record<Section["type"], SectionComponent> = {
  navbar: NavbarSection as SectionComponent,
  hero: HeroSection as SectionComponent,
  features: FeaturesSection as SectionComponent,
  menu: MenuSection as SectionComponent,
  gallery: GallerySection as SectionComponent,
  testimonials: TestimonialsSection as SectionComponent,
  about: AboutSection as SectionComponent,
  contact: ContactSection as SectionComponent,
  footer: FooterSection as SectionComponent,
};

/**
 * Renders a SiteSchema. Theme colours are CSS variables registered with @property (globals.css), so a theme
 * change cross-fades everywhere over 400 ms. Sections slide in when added, flash a glowing outline when edited,
 * and collapse when removed. `animated={false}` renders a still copy (mini previews, export).
 */
export function SiteRenderer({
  site,
  className,
  animated = true,
  interaction,
  sectionChrome,
  editorMarks = true,
}: {
  site: SiteSchema;
  /** false on published pages: leave out the editor's data-* attributes. */
  editorMarks?: boolean;
  className?: string;
  animated?: boolean;
  /** Editor only: selection / inline-editing state (click-to-select). */
  interaction?: Interaction;
  /** Editor only: extra UI rendered inside a section (e.g. the selection toolbar). */
  sectionChrome?: (section: Section, index: number, total: number) => React.ReactNode;
}) {
  const prefersReduced = useReducedMotion();
  const reduceMotion = prefersReduced || !animated;
  const language = site.language ?? "en";

  return (
    <SiteLanguageContext value={language}>
    <EditorMarksContext value={editorMarks}>
    <InteractionContext value={interaction ?? null}>
    <div
      data-interactive={interaction ? "" : undefined}
      dir={language === "ur" ? "rtl" : "ltr"}
      lang={language}
      className={cn("site-root @container min-h-full overflow-x-clip antialiased", className)}
      style={{
        ...themeToCssVars(site.theme, language),
        background: "var(--site-bg)",
        color: "var(--site-text)",
        fontFamily: "var(--site-font)",
      }}
    >
      <AnimatePresence initial={!reduceMotion}>
        {site.sections.filter((s) => !s.hidden).map((section, index, visible) => (
          <SectionBlock
            key={section.id}
            section={section}
            index={index}
            reduceMotion={reduceMotion}
            flash={animated}
            selected={interaction?.selection?.sectionId === section.id}
            chrome={sectionChrome?.(section, index, visible.length)}
          />
        ))}
      </AnimatePresence>

      {site.sections.length === 0 && (
        <div className="grid min-h-[60vh] place-items-center p-10 text-center opacity-60">
          <p>{siteText(language).empty}</p>
        </div>
      )}
    </div>
    </InteractionContext>
    </EditorMarksContext>
    </SiteLanguageContext>
  );
}

function SectionBlock({
  section,
  index,
  reduceMotion,
  flash,
  selected = false,
  chrome,
}: {
  section: Section;
  index: number;
  reduceMotion: boolean;
  flash: boolean;
  selected?: boolean;
  chrome?: React.ReactNode;
}) {
  const Component = SECTION_COMPONENTS[section.type];
  const isNav = section.type === "navbar";
  // Compared by value: every edit re-validates the site, so object identity changes even for untouched sections.
  const signature = useMemo(() => JSON.stringify([section.props, section.style]), [section.props, section.style]);
  const marks = useContext(EditorMarksContext);

  return (
    <motion.section
      id={section.type}
      data-section-id={marks ? section.id : undefined}
      data-section-type={marks ? section.type : undefined}
      data-selected={selected ? "" : undefined}
      layout={reduceMotion ? false : "position"}
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        reduceMotion
          ? { opacity: 0, transition: { duration: 0.15 } }
          : { opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, overflow: "hidden", transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] } }
      }
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: reduceMotion ? 0 : Math.min(index * 0.06, 0.4) }}
      className={cn("relative", PADDING_CLASS[section.style.padding], isNav && "sticky top-0 z-20 backdrop-blur-md")}
      style={{
        background: section.style.background ?? (isNav ? "color-mix(in oklab, var(--site-bg) 85%, transparent)" : undefined),
        transition: "background-color 400ms ease",
      }}
    >
      <SectionIdContext value={section.id}>
        <Component props={section.props as never} style={section.style} />
      </SectionIdContext>
      {flash && <ChangeFlash signature={signature} />}
      {chrome}
    </motion.section>
  );
}
