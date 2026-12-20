"use client";

import { ArrowDown, ArrowUp, Copy, Mic, Square, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { useEditorStore } from "@/lib/store";
import { requestVoice, useVoiceListening } from "@/lib/voice/voice-bus";
import { cn } from "@/lib/utils";
import type { Section } from "@/types/site";
import { SECTION_META } from "./SectionsPanel";

/**
 * Floating toolbar on the selected section: move up / down, duplicate, delete and "Speak to edit"
 * (starts the mic; the command then applies to the selection). Every action is one undoable operation.
 */
export function SectionToolbar({ section, index, total }: { section: Section; index: number; total: number }) {
  const t = useT();
  const listening = useVoiceListening();
  const label = SECTION_META[section.type].label;
  const apply = (op: Parameters<ReturnType<typeof useEditorStore.getState>["applyOperations"]>[0][number], text: string) =>
    useEditorStore.getState().applyOperations([op], text);

  return (
    <div
      role="toolbar"
      aria-label={t("sectionToolbar", { section: label })}
      data-editor-chrome
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="absolute top-2 end-2 z-30 flex items-center gap-0.5 rounded-xl border border-black/10 bg-zinc-900/95 p-1 font-sans text-white shadow-xl backdrop-blur [letter-spacing:normal]"
    >
      <span className="px-2 text-[11px] font-medium text-white/60">{label}</span>
      <ToolButton label={t("moveUp")} disabled={index === 0} onClick={() => apply({ op: "move_section", args: { sectionId: section.id, direction: "up" } }, `${t("moveUp")}: ${label}`)}>
        <ArrowUp />
      </ToolButton>
      <ToolButton
        label={t("moveDown")}
        disabled={index === total - 1}
        onClick={() => apply({ op: "move_section", args: { sectionId: section.id, direction: "down" } }, `${t("moveDown")}: ${label}`)}
      >
        <ArrowDown />
      </ToolButton>
      <ToolButton label={t("duplicate")} onClick={() => apply({ op: "duplicate_section", args: { sectionId: section.id } }, `${t("duplicate")}: ${label}`)}>
        <Copy />
      </ToolButton>
      <ToolButton label={t("delete")} onClick={() => apply({ op: "remove_section", args: { sectionId: section.id } }, `${t("delete")}: ${label}`)}>
        <Trash2 />
      </ToolButton>
      <button
        type="button"
        onClick={() => requestVoice(listening ? "stop" : "start")}
        className={cn(
          "ms-1 inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none",
          listening ? "bg-red-500 text-white hover:bg-red-500/90" : "bg-brand-fill text-white hover:bg-brand-fill/85",
        )}
      >
        {listening ? <Square className="size-3.5" aria-hidden /> : <Mic className="size-3.5" aria-hidden />}
        {listening ? t("stopAndSend") : t("speakToEdit")}
      </button>
    </div>
  );
}

function ToolButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none disabled:opacity-30 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}
