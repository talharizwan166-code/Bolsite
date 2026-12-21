"use client";

import { Copy, Download, FolderOpen, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BrandMark } from "@/components/editor/BrandMark";
import { SiteRenderer } from "@/components/renderer/SiteRenderer";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { translate, useT } from "@/lib/i18n";
import type { ProjectRepo } from "@/lib/project-repo";
import { repoFor } from "@/lib/active-repo";
import { useAuth } from "@/lib/auth/use-auth";
import { downloadText, projectFromJson, projectToJson, slugify, type Project } from "@/lib/projects";
import { useSettings } from "@/lib/settings";
import { UploadLocalOffer } from "./UploadLocalOffer";

const PREVIEW_WIDTH = 1280;

/** The repo's projects; a cloud read that fails shows a toast and an empty list. */
const listOf = (repo: ProjectRepo) =>
  repo.list().catch(() => {
    toast.error(translate("cloudLoadFailed"), { id: "cloud-load" });
    return [] as Project[];
  });

/** "/projects": every saved project as a card with a live mini preview, plus import / export of .json backups. */
export function ProjectsPage() {
  const t = useT();
  const router = useRouter();
  const [confirm, setConfirm] = useState<Project | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ui = useSettings((s) => s.uiLanguage);
  // Signed in = projects in your account (Supabase); otherwise the ones in this browser (IndexedDB).
  const { status } = useAuth();
  const repo = status === "loading" ? null : repoFor(status);
  const cloud = repo?.kind === "cloud";
  const failedText = cloud ? t("cloudSaveFailed") : t("storageBlocked");
  // The list remembers which store it came from, so signing in/out never shows the other store's list.
  const [loaded, setLoaded] = useState<{ repo: ProjectRepo; list: Project[] } | null>(null);
  const projects = loaded && loaded.repo === repo ? loaded.list : null;

  const refresh = useCallback(() => {
    if (!repo) return Promise.resolve();
    return listOf(repo).then((list) => setLoaded({ repo, list }));
  }, [repo]);
  useEffect(() => {
    void useSettings.persist.rehydrate();
  }, []);
  useEffect(() => {
    if (!repo) return;
    let alive = true;
    listOf(repo).then((list) => alive && setLoaded({ repo, list }));
    return () => {
      alive = false;
    };
  }, [repo]);

  const onImport = async (file: File | undefined) => {
    if (!file || !repo) return;
    try {
      const project = await repo.create(projectFromJson(await file.text()).site);
      if (!project) throw new Error(failedText);
      toast.success(t("imported", { name: project.name }));
      void refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("importFailed"));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div dir={ui === "ur" ? "rtl" : "ltr"} lang={ui} className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-sidebar/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-5">
          <Link href="/" aria-label="BolSite home">
            <BrandMark />
          </Link>
          <h1 className="ms-2 text-sm font-medium text-muted-foreground">{t("myProjects")}</h1>
          <div className="ms-auto flex items-center gap-2">
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label={t("importJson")} onChange={(e) => void onImport(e.target.files?.[0])} />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload /> {t("importJson")}
            </Button>
            <Link href="/editor?new=1" className={cn(buttonVariants({ size: "sm" }), "bg-brand-fill text-brand-foreground hover:bg-brand-fill/85")}>
              <Plus /> {t("newSite")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10">
        {projects === null ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-24 text-center">
            <FolderOpen className="size-10 text-muted-foreground/60" aria-hidden />
            <p className="max-w-sm text-muted-foreground">{t(cloud ? "noProjectsCloud" : "noProjects")}</p>
            <Link href="/editor?new=1" className={cn(buttonVariants(), "bg-brand-fill text-brand-foreground hover:bg-brand-fill/85")}>
              <Plus /> {t("newSite")}
            </Link>
          </div>
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("myProjects")}>
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                onOpen={() => router.push(`/editor?project=${p.id}`)}
                onDuplicate={async () => {
                  const copy = await repo?.duplicate(p);
                  if (copy) {
                    toast.success(t("duplicated", { name: copy.name }));
                    void refresh();
                  } else toast.error(failedText);
                }}
                onExport={() => downloadText(`${slugify(p.name)}.bolsite.json`, projectToJson(p))}
                onDelete={() => setConfirm(p)}
              />
            ))}
          </ul>
        )}
      </main>

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>{t(cloud ? "deleteTextCloud" : "deleteText", { name: confirm?.name ?? "" })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (confirm && repo && !(await repo.delete(confirm.id))) toast.error(failedText);
                setConfirm(null);
                void refresh();
              }}
            >
              <Trash2 /> {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UploadLocalOffer onUploaded={() => void refresh()} />
    </div>
  );
}

function ProjectCard({
  project,
  onOpen,
  onDuplicate,
  onExport,
  onDelete,
}: {
  project: Project;
  onOpen: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / PREVIEW_WIDTH));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <li className="group overflow-hidden rounded-2xl border bg-card/60 transition-shadow hover:shadow-lg" data-project-id={project.id}>
      {/* The preview contains the site's own buttons, so the click target is a sibling overlay, never a wrapping <button>. */}
      <div ref={frameRef} className="relative aspect-[16/10] overflow-hidden border-b bg-white">
        <div className="pointer-events-none absolute top-0 start-0 origin-top-left" style={{ width: PREVIEW_WIDTH, transform: `scale(${scale})` }} inert aria-hidden>
          <SiteRenderer site={project.site} animated={false} />
        </div>
        <button type="button" onClick={onOpen} className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand" aria-label={`${t("open")} ${project.name}`} />
      </div>
      <div className="flex items-center gap-2 p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" dir="auto">
            {project.name}
          </p>
          <p className="text-xs text-muted-foreground">{t("edited", { when: relativeTime(project.updatedAt) })}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label={`${t("duplicate")} ${project.name}`} title={t("duplicate")} onClick={onDuplicate}>
          <Copy />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`${t("exportJson")} ${project.name}`} title={t("exportJson")} onClick={onExport}>
          <Download />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`${t("delete")} ${project.name}`} title={t("delete")} onClick={onDelete}>
          <Trash2 />
        </Button>
        <Button size="sm" variant="outline" onClick={onOpen}>
          {t("open")}
        </Button>
      </div>
    </li>
  );
}

function relativeTime(time: number): string {
  const rtf = new Intl.RelativeTimeFormat(useSettings.getState().uiLanguage === "ur" ? "ur" : "en", { numeric: "auto" });
  const s = Math.round((time - Date.now()) / 1000);
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(s, "second");
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}
