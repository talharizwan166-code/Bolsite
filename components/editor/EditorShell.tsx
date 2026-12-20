"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/lib/settings";
import { useHistoryShortcuts } from "@/lib/use-history-shortcuts";
import type { DeviceMode } from "@/types/site";
import { CommandPanel } from "./CommandPanel";
import { PreviewFrame } from "./PreviewFrame";
import { TopBar } from "./TopBar";

export function EditorShell() {
  const [device, setDevice] = useState<DeviceMode>("desktop");
  useHistoryShortcuts();
  // Load saved preferences after mount (skipHydration keeps SSR and first render identical).
  useEffect(() => {
    void useSettings.persist.rehydrate();
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <TopBar device={device} onDeviceChange={setDevice} />
      {/* Below lg the command panel docks under the preview; above lg it is a 360px sidebar. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        <div className="flex max-h-[45dvh] min-h-0 flex-col lg:max-h-none">
          <CommandPanel />
        </div>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Site preview">
          <PreviewFrame device={device} />
        </main>
      </div>
    </div>
  );
}
