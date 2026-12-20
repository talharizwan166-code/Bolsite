"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isTextInput } from "@/lib/voice/speech-utils";

const GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: "Voice and commands",
    items: [
      { keys: ["Space"], label: "Hold to talk (when not typing)" },
      { keys: ["/"], label: "Focus the command box" },
      { keys: ["Enter"], label: "Send the typed command" },
      { keys: ["Shift", "Enter"], label: "New line in the command box" },
    ],
  },
  {
    title: "Editing",
    items: [
      { keys: ["Ctrl", "Z"], label: "Undo" },
      { keys: ["Ctrl", "Shift", "Z"], label: "Redo (also Ctrl+Y)" },
      { keys: ["Click"], label: "Select a section or text in the preview" },
      { keys: ["Double-click"], label: "Edit a text in place (Enter saves)" },
      { keys: ["Esc"], label: "Clear the selection" },
    ],
  },
  {
    title: "Editor",
    items: [
      { keys: ["?"], label: "Show this list" },
      { keys: ["Ctrl", "E"], label: "Export the site as HTML" },
    ],
  },
];

/** Keyboard shortcuts reference. Opens with "?" (when not typing) or from the top bar. */
export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Speak, type or use these keys. On a Mac use ⌘ instead of Ctrl.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="mb-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{g.title}</h3>
              <ul className="flex flex-col gap-1.5">
                {g.items.map((item) => (
                  <li key={item.label} className="flex items-center justify-between gap-4 text-sm">
                    <span className="text-foreground/90">{item.label}</span>
                    <span className="flex shrink-0 gap-1">
                      {item.keys.map((k) => (
                        <kbd key={k} className="min-w-6 rounded-md border bg-muted px-1.5 py-0.5 text-center font-mono text-[11px] text-muted-foreground">
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Open state for the dialog, toggled by "?" anywhere outside text fields. */
export function useShortcutsDialog() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || isTextInput(document.activeElement)) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return [open, setOpen] as const;
}
