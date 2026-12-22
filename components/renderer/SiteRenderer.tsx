"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";
import type { Section, SiteSchema } from "@/types/site";
import { ChangeFlash } from "./ChangeFlash";
import { SiteLanguageContext, siteText, type SiteText } from "./site-text";
import { EditorMarksContext, ExportContext, FormEndpointContext, InteractionContext, SectionIdContext, type Interaction } from "./interaction";
import { SECTION_COMPONENTS, SiteRoot, StillSections, sectionBackground, sectionClass, sectionCtxFor } from "./StaticSite";
import type { SectionCtx } from "./section-ctx";

/**
 * Renders a SiteSchema in the editor. Theme colours are CSS variables registered with @property (globals.css),
 * so a theme change cross-fades everywhere over 400 ms. Sections slide in when added, flash a glowing outline
 * when edited, and collapse when removed. `animated={false}` renders a still copy (mini previews, export) with
 * the same markup as published pages (StaticSite.tsx).
 */
export function SiteRenderer({
  site,
  className,
  animated = true,
  interaction,
  sectionChrome,
  editorMarks = true,
  formEndpoint = null,
  staticExport = false,
}: {
  /** Rendering the exported HTML file (no JavaScript): booking/ordering fall back to links or are left out. */
  staticExport?: boolean;
  site: SiteSchema;
  /** Exports of published projects: where the contact form posts (the live submissions API). */
  formEndpoint?: string | null;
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
  const text = siteText(language);
  const selectedId = interaction?.selection?.sectionId;
  const ctxOf = sectionCtxFor(site);

  return (
    <SiteLanguageContext value={language}>
    <EditorMarksContext value={editorMarks}>
    <InteractionContext value={interaction ?? null}>
    <FormEndpointContext value={formEndpoint}>
    <ExportContext value={staticExport}>
      <SiteRoot site={site} className={className} interactive={Boolean(interaction)}>
        {animated ? (
          <AnimatePresence initial={!reduceMotion}>
            {site.sections.filter((s) => !s.hidden).map((section, index, visible) => (
              <SectionBlock
                key={section.id}
                section={section}
                text={text}
                ctx={ctxOf(section)}
                index={index}
                reduceMotion={reduceMotion}
                marks={editorMarks}
                selected={selectedId === section.id}
                chrome={sectionChrome?.(section, index, visible.length)}
              />
            ))}
          </AnimatePresence>
        ) : (
          // Still copy: plain <section>s, no framer-motion work to hydrate.
          <StillSections
            site={site}
            marks={editorMarks}
            selectedId={selectedId}
            chrome={sectionChrome}
            wrap={(section, content) => <SectionIdContext value={section.id}>{content}</SectionIdContext>}
          />
        )}
      </SiteRoot>
    </ExportContext>
    </FormEndpointContext>
    </InteractionContext>
    </EditorMarksContext>
    </SiteLanguageContext>
  );
}

function SectionBlock({
  section,
  text,
  ctx,
  index,
  reduceMotion,
  marks,
  selected = false,
  chrome,
}: {
  section: Section;
  text: SiteText;
  ctx: SectionCtx;
  index: number;
  reduceMotion: boolean;
  marks: boolean;
  selected?: boolean;
  chrome?: React.ReactNode;
}) {
  const Component = SECTION_COMPONENTS[section.type];
  // Compared by value: every edit re-validates the site, so object identity changes even for untouched sections.
  const signature = useMemo(() => JSON.stringify([section.props, section.style]), [section.props, section.style]);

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
      className={sectionClass(section)}
      style={{ background: sectionBackground(section), transition: "background-color 400ms ease" }}
    >
      <SectionIdContext value={section.id}>
        <Component props={section.props as never} style={section.style} text={text} ctx={ctx} />
      </SectionIdContext>
      <ChangeFlash signature={signature} />
      {chrome}
    </motion.section>
  );
}
