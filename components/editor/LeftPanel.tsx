"use client";

import { Loader2, Mic, Palette, Rows3 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MicButton } from "@/components/voice/MicButton";
import { VoiceSettings } from "@/components/voice/VoiceSettings";
import { VoiceStatus } from "@/components/voice/VoiceStatus";
import { runCommand } from "@/lib/run-command";
import { useSettings } from "@/lib/settings";
import { useEditorStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CommandPanel } from "./CommandPanel";
import { SectionsPanel } from "./SectionsPanel";
import { ThemePanel } from "./ThemePanel";

/**
 * The editor's left panel: Voice (log + timeline + command box), Sections (reorder, hide) and Theme tabs.
 * The pipeline status and the mic sit below the tabs so push-to-talk works whichever tab is open.
 * `showMic={false}` on phones, where the mic is a floating button instead (only one MicButton may be mounted).
 */
export function LeftPanel({ showMic = true, className }: { showMic?: boolean; className?: string }) {
  const thinking = useEditorStore((s) => s.thinking);
  const voiceEngine = useSettings((s) => s.voiceEngine);
  const voiceLanguage = useSettings((s) => s.voiceLanguage);
  const t = useT();

  return (
    <aside className={cn("flex min-h-0 flex-col bg-sidebar", className)} aria-label="Editor panel">
      <Tabs defaultValue="voice" className="min-h-0 flex-1 gap-0">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3">
          <TabsList className="h-8!">
            <TabsTrigger value="voice" className="px-2.5 text-[12px]">
              <Mic /> {t("tabVoice")}
            </TabsTrigger>
            <TabsTrigger value="sections" className="px-2.5 text-[12px]">
              <Rows3 /> {t("tabSections")}
            </TabsTrigger>
            <TabsTrigger value="theme" className="px-2.5 text-[12px]">
              <Palette /> {t("tabTheme")}
            </TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-1">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap",
                thinking
                  ? "border-brand/30 bg-brand/10 text-brand"
                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300",
              )}
            >
              {thinking && <Loader2 className="size-2.5 animate-spin" aria-hidden />}
              {thinking ? t("thinking") : t("ready")}
            </span>
            <VoiceSettings />
          </div>
        </div>
        <TabsContent value="voice" className="flex min-h-0 flex-col">
          <CommandPanel />
        </TabsContent>
        <TabsContent value="sections" className="thin-scroll min-h-0 overflow-y-auto">
          <SectionsPanel />
        </TabsContent>
        <TabsContent value="theme" className="thin-scroll min-h-0 overflow-y-auto">
          <ThemePanel />
        </TabsContent>
      </Tabs>
      <VoiceStatus />
      {showMic && (
        <MicButton busy={thinking} engine={voiceEngine} language={voiceLanguage} onTranscript={(text) => void runCommand(text, { spoken: true })} />
      )}
    </aside>
  );
}
