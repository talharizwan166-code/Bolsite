"use client";

import { Check, Cloud, CloudOff, Download, FilePlus2, FolderOpen, Keyboard, Loader2, Monitor, Moon, Redo2, Rocket, Smartphone, Sun, TriangleAlert, Undo2 } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useMemo, useState, type ReactElement } from "react";
import { useAuthStore } from "@/lib/auth/use-auth";
import { liveState } from "@/lib/publish-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useT, type UIKey } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { newProject, useProjectStore } from "@/lib/use-project-sync";
import { useEditorStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { DeviceMode } from "@/types/site";
import { BrandMark } from "./BrandMark";
import { UserMenu } from "@/components/auth/UserMenu";
import { InboxButton } from "@/components/inbox/InboxButton";

function Hint({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

const DEVICES: { mode: DeviceMode; icon: typeof Monitor; label: UIKey }[] = [
  { mode: "desktop", icon: Monitor, label: "desktopPreview" },
  { mode: "mobile", icon: Smartphone, label: "mobilePreview" },
];

type Props = {
  device: DeviceMode;
  onDeviceChange: (d: DeviceMode) => void;
  onShowShortcuts: () => void;
  onExport: () => void;
  onPublish: () => void;
  /** Phones: no device toggle (the preview is already full screen) and fewer buttons. */
  compact?: boolean;
};

export function TopBar({ device, onDeviceChange, onShowShortcuts, onExport, onPublish, compact = false }: Props) {
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  // Supabase not configured on this server: publishing is impossible, so the button is disabled.
  const localOnly = useAuthStore((s) => s.status === "local-only");
  const t = useT();
  // Actions on the open project wait until it has loaded (otherwise they would act on the placeholder site).
  const loadingProject = useProjectStore((s) => s.status === "loading");

  return (
    <header className="relative z-10 flex h-13 shrink-0 items-center gap-2 border-b bg-sidebar px-3 sm:gap-3 sm:px-4">
      <BrandMark className={cn(compact && "[&>span:last-child]:hidden")} />
      <Separator orientation="vertical" className="mx-0.5 h-5!" />
      <ProjectName />
      {!compact && <SaveStatus />}
      <LiveBadge onClick={onPublish} />

      {!compact && (
        <div
          role="radiogroup"
          aria-label={t("previewDevice")}
          className="flex items-center rounded-lg border bg-background/60 p-0.5 lg:absolute lg:left-1/2 lg:-translate-x-1/2"
        >
          {DEVICES.map(({ mode, icon: Icon, label }) => (
            <Hint key={mode} label={t(label)}>
              <button
                type="button"
                role="radio"
                aria-checked={device === mode}
                aria-label={t(label)}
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

      <div className="ms-auto flex items-center gap-1">
        <Hint label={t("undoHint")}>
          <Button variant="ghost" size="icon-sm" aria-label={t("undo")} disabled={!canUndo} onClick={undo}>
            <Undo2 />
          </Button>
        </Hint>
        <Hint label={t("redoHint")}>
          <Button variant="ghost" size="icon-sm" aria-label={t("redo")} disabled={!canRedo} onClick={redo}>
            <Redo2 />
          </Button>
        </Hint>
        <Separator orientation="vertical" className="mx-1 hidden h-5! sm:block" />
        <Hint label={t("newSite")}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("newSite")}
            disabled={loadingProject}
            onClick={() => void newProject()}
          >
            <FilePlus2 />
          </Button>
        </Hint>
        <InboxButton />
        <Hint label={t("myProjects")}>
          <Link href="/projects" aria-label={t("myProjects")} className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
            <FolderOpen />
          </Link>
        </Hint>
        <ThemeToggle />
        <UiLanguageToggle />
        {!compact && (
          <Hint label={t("shortcutsHint")}>
            <Button variant="ghost" size="icon-sm" aria-label={t("shortcuts")} onClick={onShowShortcuts}>
              <Keyboard />
            </Button>
          </Hint>
        )}
        <Separator orientation="vertical" className="mx-1 hidden h-5! sm:block" />
        <Hint label={`${t("exportHint")} (Ctrl+E)`}>
          <Button variant="outline" size="sm" onClick={onExport} aria-label={t("export")} disabled={loadingProject}>
            <Download /> <span className={cn(compact && "sr-only")}>{t("export")}</span>
          </Button>
        </Hint>
        <Hint label={t(localOnly ? "publishLocalOnly" : "publishHint")}>
          <span className="inline-flex">
            <Button size="sm" className="bg-brand-fill text-brand-foreground hover:bg-brand-fill/85" disabled={localOnly || loadingProject} onClick={onPublish} aria-label={t("publish")}>
              <Rocket /> <span className={cn(compact && "sr-only")}>{t("publish")}</span>
            </Button>
          </span>
        </Hint>
        <UserMenu compact={compact} />
      </div>
    </header>
  );
}

/** Light / dark editor theme. Both icons render and CSS shows the right one, so there is no hydration mismatch. */
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const t = useT();
  return (
    <Hint label={t("themeToggle")}>
      <Button variant="ghost" size="icon-sm" aria-label={t("themeToggleLabel")} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
        <Sun className="dark:hidden" />
        <Moon className="hidden dark:block" />
      </Button>
    </Hint>
  );
}

/** Auto-save state of the open project (IndexedDB, or Supabase when signed in). */
function SaveStatus() {
  const status = useProjectStore((s) => s.status);
  const cloud = useProjectStore((s) => s.repo.kind === "cloud");
  const t = useT();
  if (status === "loading") return null;
  const warn = "text-amber-600 dark:text-amber-300";
  const view = {
    saved: { icon: cloud ? <Cloud className="size-3" /> : <Check className="size-3" />, text: t(cloud ? "savedCloud" : "saved"), cls: "text-muted-foreground" },
    saving: { icon: <Loader2 className="size-3 animate-spin" />, text: t("saving"), cls: "text-muted-foreground" },
    unsaved: { icon: <span className="size-1.5 rounded-full bg-amber-500" />, text: t("unsaved"), cls: "text-muted-foreground" },
    unavailable: { icon: <CloudOff className="size-3" />, text: t("notSaved"), cls: warn },
    error: { icon: <CloudOff className="size-3" />, text: t("notSavedOffline"), cls: warn },
    conflict: { icon: <TriangleAlert className="size-3" />, text: t("changedElsewhere"), cls: warn },
  }[status];
  return (
    <span
      className={cn("hidden items-center gap-1.5 text-[11px] whitespace-nowrap md:inline-flex", view.cls)}
      role="status"
      data-testid="save-status"
      data-status={status}
      data-store={cloud ? "cloud" : "local"}
    >
      {view.icon}
      {view.text}
    </span>
  );
}

/** "Live" (green) or "Changes not published" (amber) for a published project; nothing otherwise. Opens the Publish dialog. */
function LiveBadge({ onClick }: { onClick: () => void }) {
  const publish = useProjectStore((s) => s.project?.publish);
  const site = useEditorStore((s) => s.site);
  const state = useMemo(() => liveState(publish, site), [publish, site]);
  const t = useT();
  if (state === "unpublished") return null;
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="live-badge"
      data-state={state}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        state === "live"
          ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
          : "border-amber-500/40 text-amber-700 dark:text-amber-300",
      )}
    >
      <span className={cn("size-1.5 rounded-full", state === "live" ? "bg-emerald-500" : "bg-amber-500")} aria-hidden />
      {t(state === "live" ? "liveBadge" : "changesNotPublished")}
    </button>
  );
}

/** English ⇄ اردو for the editor UI. The button shows the language you can switch TO. */
function UiLanguageToggle() {
  const lang = useSettings((s) => s.uiLanguage);
  const t = useT();
  return (
    <Hint label={t("uiLanguageLabel")}>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("uiLanguageLabel")}
        onClick={() => useSettings.getState().setUiLanguage(lang === "ur" ? "en" : "ur")}
        className={cn("px-2 text-[13px]", lang === "en" && "font-[family-name:var(--font-site-naskh)]")}
      >
        {t("uiLanguage")}
      </Button>
    </Hint>
  );
}

/** The site name, editable in place. Enter or blur saves (as an undoable rename_site), Escape cancels. */
function ProjectName() {
  const name = useEditorStore((s) => s.site.name);
  const [draft, setDraft] = useState<string | null>(null);
  const t = useT();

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
      aria-label={t("projectName")}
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
