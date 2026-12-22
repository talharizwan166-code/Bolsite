import type { ComponentType, ReactNode } from "react";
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
import { FloatingWhatsApp, WhatsAppSection } from "./sections/WhatsAppSection";
import { BookingSection } from "./sections/BookingSection";
import { siteText, type SiteText } from "./site-words";
import type { SectionCtx } from "./section-ctx";
import { businessWhatsApp, floatingWhatsApp } from "@/lib/site-contact";

/**
 * The still (non-animated) site renderer. No "use client", no hooks, no context: it works as a Server
 * Component (published pages /s/[slug], where only small islands like Typed and ContactForm hydrate) and
 * inside the client SiteRenderer (mini previews, export). Section components take the fixed words as `text`.
 */

export type SectionComponent = ComponentType<{ props: never; style: SectionStyle; text: SiteText; ctx: SectionCtx }>;

/** Section type → renderer component. Adding a section type = add a schema + a line here. */
export const SECTION_COMPONENTS: Record<Section["type"], SectionComponent> = {
  navbar: NavbarSection as SectionComponent,
  hero: HeroSection as SectionComponent,
  features: FeaturesSection as SectionComponent,
  menu: MenuSection as SectionComponent,
  gallery: GallerySection as SectionComponent,
  testimonials: TestimonialsSection as SectionComponent,
  about: AboutSection as SectionComponent,
  contact: ContactSection as SectionComponent,
  footer: FooterSection as SectionComponent,
  whatsapp: WhatsAppSection as SectionComponent,
  booking: BookingSection as SectionComponent,
};

/** Per-site facts for section components (see section-ctx.ts). */
export function sectionCtxFor(site: SiteSchema) {
  const whatsapp = businessWhatsApp(site);
  const floating = floatingWhatsApp(site) !== null;
  return (section: Section): SectionCtx => ({ sectionId: section.id, whatsapp, floatingWhatsApp: floating });
}

/** A floating WhatsApp section takes no room in the page: its button is drawn once by SiteRoot. */
const isFloating = (section: Section) => section.type === "whatsapp" && section.props.display === "floating";

export const sectionClass = (section: Section) =>
  isFloating(section) ? "relative h-0 p-0" : cn("relative", PADDING_CLASS[section.style.padding], section.type === "navbar" && "sticky top-0 z-20 backdrop-blur-md");

export const sectionBackground = (section: Section) =>
  section.style.background ?? (section.type === "navbar" ? "color-mix(in oklab, var(--site-bg) 85%, transparent)" : undefined);

/** The themed root: CSS variables, direction and language of the site. */
export function SiteRoot({
  site,
  className,
  interactive = false,
  children,
}: {
  site: SiteSchema;
  className?: string;
  interactive?: boolean;
  children: ReactNode;
}) {
  const language = site.language ?? "en";
  const floating = floatingWhatsApp(site);
  return (
    <div
      data-interactive={interactive ? "" : undefined}
      dir={language === "ur" ? "rtl" : "ltr"}
      lang={language}
      className={cn("site-root @container min-h-full overflow-x-clip antialiased", className)}
      style={{ ...themeToCssVars(site.theme, language), background: "var(--site-bg)", color: "var(--site-text)", fontFamily: "var(--site-font)" }}
    >
      {children}
      {floating && <FloatingWhatsApp props={floating.props} text={siteText(language)} />}
      {site.sections.length === 0 && (
        <div className="grid min-h-[60vh] place-items-center p-10 text-center opacity-60">
          <p>{siteText(language).empty}</p>
        </div>
      )}
    </div>
  );
}

/** Visible sections as plain <section>s. `marks` adds the editor's data-section-* attributes. */
export function StillSections({
  site,
  marks = true,
  selectedId,
  chrome,
  wrap,
}: {
  site: SiteSchema;
  marks?: boolean;
  selectedId?: string;
  chrome?: (section: Section, index: number, total: number) => ReactNode;
  /** Client-side only: wraps each section's content (SiteRenderer adds its SectionIdContext). */
  wrap?: (section: Section, content: ReactNode) => ReactNode;
}) {
  const text = siteText(site.language ?? "en");
  const ctxOf = sectionCtxFor(site);
  return site.sections
    .filter((s) => !s.hidden)
    .map((section, index, visible) => {
      const Component = SECTION_COMPONENTS[section.type];
      const content = <Component props={section.props as never} style={section.style} text={text} ctx={ctxOf(section)} />;
      return (
        <section
          key={section.id}
          id={section.type}
          {...(marks ? { "data-section-id": section.id, "data-section-type": section.type } : {})}
          {...(selectedId === section.id ? { "data-selected": "" } : {})}
          className={sectionClass(section)}
          style={{ background: sectionBackground(section) }}
        >
          {wrap ? wrap(section, content) : content}
          {chrome?.(section, index, visible.length)}
        </section>
      );
    });
}

/** A whole site, still. Server-safe. */
export function StaticSite({ site, className, marks = false }: { site: SiteSchema; className?: string; marks?: boolean }) {
  return (
    <SiteRoot site={site} className={className}>
      <StillSections site={site} marks={marks} />
    </SiteRoot>
  );
}
