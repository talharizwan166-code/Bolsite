"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ComponentType } from "react";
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

export function SiteRenderer({ site, className }: { site: SiteSchema; className?: string }) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      className={cn("@container min-h-full overflow-x-clip antialiased", className)}
      style={{
        ...themeToCssVars(site.theme),
        background: "var(--site-bg)",
        color: "var(--site-text)",
        fontFamily: "var(--site-font)",
        transition: "background-color 400ms ease, color 400ms ease",
      }}
    >
      <AnimatePresence initial={!reduceMotion} mode="popLayout">
        {site.sections.map((section, index) => {
          const Component = SECTION_COMPONENTS[section.type];
          const isNav = section.type === "navbar";
          return (
            <motion.section
              key={section.id}
              id={section.type}
              data-section-id={section.id}
              data-section-type={section.type}
              layout={reduceMotion ? false : "position"}
              initial={reduceMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, transition: { duration: 0.2 } }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: reduceMotion ? 0 : Math.min(index * 0.06, 0.4) }}
              className={cn(
                "relative",
                PADDING_CLASS[section.style.padding],
                isNav && "sticky top-0 z-20 backdrop-blur-md",
              )}
              style={{
                background: section.style.background
                  ?? (isNav ? "color-mix(in oklab, var(--site-bg) 85%, transparent)" : undefined),
                transition: "background-color 400ms ease",
              }}
            >
              <Component props={section.props as never} style={section.style} />
            </motion.section>
          );
        })}
      </AnimatePresence>

      {site.sections.length === 0 && (
        <div className="grid min-h-[60vh] place-items-center p-10 text-center opacity-60">
          <p>This site has no sections yet.</p>
        </div>
      )}
    </div>
  );
}
