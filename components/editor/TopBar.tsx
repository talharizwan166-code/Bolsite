"use client";

import { Download, FilePlus2, Keyboard, Monitor, Moon, Redo2, Rocket, Smartphone, Sun, Undo2 } from "lucide-react";
import { useTheme } from "next-themes";
import { useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { newSiteOperation } from "@/lib/blank-site";
import { useEditorStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { DeviceMode } from "@/types/site";
import { BrandMark } from "./BrandMark";

function Hint({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

const DEVICES: { mode: DeviceMode; icon: typeof Monitor; label: string }[] = [
  { mode: "desktop", icon: Monitor, label: "Desktop preview" },
  { mode: "mobile", icon: Smartphone, label: "Mobile preview" },
];

type Props = {
  device: DeviceMode;
  onDeviceChange: (d: DeviceMode) => void;
  onShowShortcuts: () => void;
  /** Phones: no device toggle (the preview is already full screen) and fewer buttons. */
  compact?: boolean;
};

export function TopBar({ device, onDeviceChange, onShowShortcuts, compact = false }: Props) {
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  return (
    <header className="relative z-10 flex h-13 shrink-0 items-center gap-2 border-b bg-sidebar px-3 sm:gap-3 sm:px-4">
      <BrandMark className={cn(compact && "[&>span:last-child]:hidden")} />
      <Separator orientation="vertical" className="mx-0.5 h-5!" />
      <ProjectName />

      {!compact && (
        <div
          role="radiogroup"
          aria-label="Preview device"
          className="flex items-center rounded-lg border bg-background/60 p-0.5 lg:absolute lg:left-1/2 lg:-translate-x-1/2"
        >
          {DEVICES.map(({ mode, icon: Icon, label }) => (
            <Hint key={mode} label={label}>
              <button
                type="button"
                role="radio"
                aria-checked={device === mode}
                aria-label={label}
                onClick={() => onDeviceChange(mode)}
                className={cn(
                  "grid h-7 w-9 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  device === mode && "bg-secondary text-foreground shadow-sm",
                )}
              >
                <Icon className="size-4" />
              </button>
            </Hint>
          ))}
        </div>
      )}

      <div className="ml-auto flex items-center gap-1">
        <Hint label="Undo (Ctrl+Z)">
          <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!canUndo} onClick={undo}>
            <Undo2 />
          </Button>
        </Hint>
        <Hint label="Redo (Ctrl+Shift+Z)">
          <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!canRedo} onClick={redo}>
            <Redo2 />
          </Button>
        </Hint>
        <Separator orientation="vertical" className="mx-1 hidden h-5! sm:block" />
        <Hint label="New site">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="New site"
            onClick={() => useEditorStore.getState().applyOperations([newSiteOperation()], "New site")}
          >
            <FilePlus2 />
          </Button>
        </Hint>
        <ThemeToggle />
        {!compact && (
          <Hint label="Keyboard shortcuts (?)">
            <Button variant="ghost" size="icon-sm" aria-label="Keyboard shortcuts" onClick={onShowShortcuts}>
              <Keyboard />
            </Button>
          </Hint>
        )}
        <Separator orientation="vertical" className="mx-1 hidden h-5! sm:block" />
        <Hint label="Export arrives in Week 7">
          <span className="hidden sm:inline-flex">
            <Button variant="outline" size="sm" disabled>
              <Download /> Export
            </Button>
          </span>
        </Hint>
        <Hint label="Publishing is coming soon">
          <span className="inline-flex">
            <Button size="sm" className="bg-brand-fill text-brand-foreground hover:bg-brand-fill/85" disabled>
              <Rocket /> <span className={cn(compact && "sr-only")}>Publish</span>
            </Button>
          </span>
        </Hint>
      </div>
    </header>
  );
}

/** Light / dark editor theme. Both icons render and CSS shows the right one, so there is no hydration mismatch. */
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Hint label="Light / dark mode">
      <Button variant="ghost" size="icon-sm" aria-label="Toggle light or dark mode" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
        <Sun className="dark:hidden" />
        <Moon className="hidden dark:block" />
      </Button>
    </Hint>
  );
}

/** The site name, editable in place. Enter or blur saves (as an undoable rename_site), Escape cancels. */
function ProjectName() {
  const name = useEditorStore((s) => s.site.name);
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    const next = draft?.trim();
    setDraft(null);
    if (next && next !== name) {
      useEditorStore.getState().applyOperations([{ op: "rename_site", args: { name: next.slice(0, 80) } }], `Renamed the site to "${next}"`);
    }
  };

  return (
    <input
      value={draft ?? name}
      maxLength={80}
      aria-label="Project name"
      spellCheck={false}
      onFocus={(e) => {
        setDraft(name);
        e.currentTarget.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(null);
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      className="field-sizing-content max-w-[40vw] min-w-16 truncate rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium outline-none hover:border-border focus:border-brand/60 focus:bg-background/60 sm:max-w-64"
    />
  );
}
