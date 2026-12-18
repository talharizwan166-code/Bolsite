"use client";

import { Download, Monitor, Redo2, Rocket, Smartphone, Undo2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/lib/store";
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

export function TopBar({ device, onDeviceChange }: { device: DeviceMode; onDeviceChange: (d: DeviceMode) => void }) {
  const siteName = useEditorStore((s) => s.site.name);
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  return (
    <header className="relative z-10 flex h-13 shrink-0 items-center gap-3 border-b bg-sidebar px-3 sm:px-4">
      <BrandMark />
      <Separator orientation="vertical" className="mx-1 h-5!" />
      <div className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden text-muted-foreground sm:inline">Projects</span>
        <span className="hidden text-muted-foreground/50 sm:inline">/</span>
        <span className="truncate font-medium">{siteName}</span>
      </div>

      {/* Device toggle, centred on wide screens */}
      <div
        role="radiogroup"
        aria-label="Preview device"
        className="flex items-center rounded-lg border bg-background/60 p-0.5 md:absolute md:left-1/2 md:-translate-x-1/2"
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

      <div className="ml-auto flex items-center gap-1.5">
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
        <Button variant="outline" size="sm" className="hidden sm:inline-flex" disabled>
          <Download /> Export
        </Button>
        <Button size="sm" className="bg-brand text-brand-foreground hover:bg-brand/85" disabled>
          <Rocket /> Publish
        </Button>
      </div>
    </header>
  );
}
