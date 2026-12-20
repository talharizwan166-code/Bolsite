"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import { Lock, RotateCw } from "lucide-react";
import { SiteRenderer } from "@/components/renderer/SiteRenderer";
import { FONT_LABEL } from "@/lib/fonts";
import { useEditorStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { EmptyCanvas } from "./EmptyCanvas";
import { useT } from "@/lib/i18n";
import type { DeviceMode } from "@/types/site";

const WIDTH: Record<DeviceMode, number> = { desktop: 1280, mobile: 390 };

function slugify(name: string) {
  return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-site";
}

/** `fullBleed` (phones): no canvas padding, browser chrome or status strip; the site fills the screen. */
export function PreviewFrame({ device, fullBleed = false }: { device: DeviceMode; fullBleed?: boolean }) {
  const site = useEditorStore((s) => s.site);
  const thinking = useEditorStore((s) => s.thinking);
  const mobile = device === "mobile";
  const scrollRef = useAutoScrollToNewSection(site.sections.map((s) => s.id).join(","));
  const empty = site.sections.every((s) => s.hidden);
  const t = useT();

  return (
    <div className={cn("canvas-grid flex min-h-0 flex-1 flex-col items-center overflow-hidden", !fullBleed && "p-3 sm:p-6")}>
      <motion.div
        initial={false}
        animate={{ maxWidth: WIDTH[device] }}
        transition={{ type: "spring", stiffness: 260, damping: 32 }}
        className={cn(
          "flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-background",
          !fullBleed &&
            "border border-black/10 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.35)] dark:border-white/10 dark:shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7),0_0_0_1px_rgba(255,255,255,0.03)]",
          !fullBleed && (mobile ? "rounded-[28px]" : "rounded-xl"),
        )}
      >
        {/* Browser chrome */}
        <div className={cn("flex h-10 shrink-0 items-center gap-3 border-b bg-sidebar px-3.5", fullBleed && "hidden")}>
          <div className={cn("flex gap-1.5", mobile && "hidden")} aria-hidden>
            <span className="size-2.5 rounded-full bg-[#ff5f57]/90" />
            <span className="size-2.5 rounded-full bg-[#febc2e]/90" />
            <span className="size-2.5 rounded-full bg-[#28c840]/90" />
          </div>
          <div className="mx-auto flex h-6 max-w-md min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md bg-background/70 px-3 text-xs text-muted-foreground">
            <Lock className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{slugify(site.name)}.bolsite.app</span>
          </div>
          <RotateCw className={cn("size-3.5 text-muted-foreground/70", mobile && "hidden")} aria-hidden />
        </div>

        {/* Live site (+ shimmer while the agent is thinking, pinned over the visible area) */}
        <div className="relative flex min-h-0 flex-1 flex-col" aria-busy={thinking}>
          <div ref={scrollRef} data-testid="preview-scroll" className="thin-scroll relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white">
            {empty ? <EmptyCanvas /> : <SiteRenderer site={site} />}
          </div>
          <AnimatePresence>
            {thinking && (
              <motion.div
                key="shimmer"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="agent-shimmer pointer-events-none absolute inset-0"
                aria-hidden
              />
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Status strip */}
      <div className={cn("mt-3 flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums", fullBleed && "hidden")}>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/70" />
          {t("livePreview")}
        </span>
        <span className="text-muted-foreground/40">•</span>
        <span>{t("sectionsCount", { n: site.sections.filter((s) => !s.hidden).length })}</span>
        <span className="text-muted-foreground/40">•</span>
        <span>{site.language === "ur" ? "Noto Nastaliq Urdu" : FONT_LABEL[site.theme.font]}</span>
        <span className="text-muted-foreground/40">•</span>
        <span>{WIDTH[device]}px</span>
      </div>
    </div>
  );
}

/**
 * When sections are added, scroll the preview to the first new one (below the sticky navbar).
 * A brand-new site (every id new) scrolls back to the top instead. Nothing happens on first render.
 */
function useAutoScrollToNewSection(idList: string) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef<string[] | null>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const ids = idList ? idList.split(",") : [];
    const before = previous.current;
    previous.current = ids;
    const el = ref.current;
    if (!before || !el) return;
    const added = ids.filter((id) => !before.includes(id));
    if (!added.length) return;
    const behavior: ScrollBehavior = reduceMotion ? "auto" : "smooth";
    if (added.length === ids.length) {
      el.scrollTo({ top: 0, behavior });
      return;
    }
    // Wait a frame so the new section is mounted and measurable.
    const raf = requestAnimationFrame(() => {
      const target = el.querySelector<HTMLElement>(`[data-section-id="${CSS.escape(added[0])}"]`);
      if (!target) return;
      const nav = el.querySelector<HTMLElement>('[data-section-type="navbar"]');
      const navHeight = nav && nav !== target ? nav.getBoundingClientRect().height : 0;
      const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - navHeight - 8;
      el.scrollTo({ top: Math.max(0, top), behavior });
    });
    return () => cancelAnimationFrame(raf);
  }, [idList, reduceMotion]);

  return ref;
}
