"use client";

import { AnimatePresence, motion } from "framer-motion";
import { PanelBottomOpen, X } from "lucide-react";
import { useEffect, useState } from "react";
import { SignInBanner } from "@/components/auth/SignInBanner";
import { MicButton } from "@/components/voice/MicButton";
import { runCommand } from "@/lib/run-command";
import { useSettings } from "@/lib/settings";
import { useEditorStore } from "@/lib/store";
import { useHistoryShortcuts } from "@/lib/use-history-shortcuts";
import { useMediaQuery } from "@/lib/use-media-query";
import { useProjectStore, useProjectSync } from "@/lib/use-project-sync";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { DeviceMode } from "@/types/site";
import { LeftPanel } from "./LeftPanel";
import { PreviewFrame } from "./PreviewFrame";
import { ShortcutsDialog, useShortcutsDialog } from "./ShortcutsDialog";
import { ExportDialog } from "./ExportDialog";
import { ConflictDialog } from "./ConflictDialog";
import { PublishDialog } from "./PublishDialog";
import { UploadLocalOffer } from "@/components/projects/UploadLocalOffer";
import { TopBar } from "./TopBar";

/**
 * Editor layout.
 * - Tablet and up (≥ 768 px): left panel (320 px, 360 px on desktop) + preview.
 * - Phones: the preview fills the screen; a floating mic button talks, and a second button opens the
 *   panel (log, sections, theme) as a bottom sheet.
 */
export function EditorShell() {
  const [device, setDevice] = useState<DeviceMode>("desktop");
  const [shortcutsOpen, setShortcutsOpen] = useShortcutsDialog();
  const [exportOpen, setExportOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  // Ctrl/Cmd+E exports (instead of the browser's search-bar shortcut).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        if (useProjectStore.getState().status !== "loading") setExportOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const wide = useMediaQuery("(min-width: 768px)");
  const phone = wide === false;
  const ui = useSettings((s) => s.uiLanguage);
  useHistoryShortcuts();
  useProjectSync();
  // Until the saved project is open, editing is blocked: anything done now would be replaced by the project.
  const loadingProject = useProjectStore((s) => s.status === "loading");
  // Load saved preferences after mount (skipHydration keeps SSR and first render identical).
  useEffect(() => {
    void useSettings.persist.rehydrate();
  }, []);

  return (
    // Urdu UI: the editor mirrors (dir="rtl") and uses Noto Naskh; the site preview keeps its own direction.
    <div
      dir={ui === "ur" ? "rtl" : "ltr"}
      lang={ui}
      className={cn("flex h-dvh flex-col overflow-hidden bg-background text-foreground", ui === "ur" && "font-[family-name:var(--font-site-naskh)]")}
    >
      <TopBar
        device={device}
        onDeviceChange={setDevice}
        onShowShortcuts={() => setShortcutsOpen(true)}
        onExport={() => setExportOpen(true)}
        onPublish={() => setPublishOpen(true)}
        compact={phone}
      />
      <SignInBanner />
      {phone ? (
        <div className="flex min-h-0 flex-1 flex-col" inert={loadingProject} aria-busy={loadingProject}>
          <PhoneLayout />
        </div>
      ) : (
        <div className={cn("flex min-h-0 flex-1", loadingProject && "opacity-70 transition-opacity")} inert={loadingProject} aria-busy={loadingProject} data-testid="editor-body">
          <LeftPanel className="w-[320px] shrink-0 border-r lg:w-[360px]" />
          <main className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Site preview">
            <PreviewFrame device={device} />
          </main>
        </div>
      )}
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} />
      <PublishDialog open={publishOpen} onOpenChange={setPublishOpen} />
      <ConflictDialog />
      <UploadLocalOffer />
    </div>
  );
}

function PhoneLayout() {
  const [sheet, setSheet] = useState(false);
  const thinking = useEditorStore((s) => s.thinking);
  const voiceEngine = useSettings((s) => s.voiceEngine);
  const voiceLanguage = useSettings((s) => s.voiceLanguage);
  const t = useT();

  return (
    <>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Site preview">
        <PreviewFrame device="mobile" fullBleed />
      </main>
      <button
        type="button"
        onClick={() => setSheet(true)}
        aria-label={t("openPanel")}
        className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] start-4 z-40 grid size-12 place-items-center rounded-full border bg-popover text-popover-foreground shadow-lg"
      >
        <PanelBottomOpen className="size-5" aria-hidden />
      </button>
      <MicButton variant="fab" busy={thinking} engine={voiceEngine} language={voiceLanguage} onTranscript={(t) => void runCommand(t, { spoken: true })} />
      <AnimatePresence>
        {sheet && (
          <>
            <motion.div
              key="scrim"
              className="fixed inset-0 z-40 bg-black/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSheet(false)}
            />
            <motion.div
              key="sheet"
              role="dialog"
              aria-label="Editor panel"
              className="fixed inset-x-0 bottom-0 z-50 flex h-[75dvh] flex-col overflow-hidden rounded-t-2xl border-t bg-sidebar shadow-2xl"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
            >
              <div className="flex items-center justify-between px-3 pt-2">
                <span className="mx-auto h-1 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
                <button type="button" onClick={() => setSheet(false)} aria-label={t("closePanel")} className="absolute top-2 end-2 grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <LeftPanel showMic={false} className="flex-1" />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
