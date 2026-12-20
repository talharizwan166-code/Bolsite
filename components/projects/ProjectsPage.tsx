"use client";

import { Copy, Download, FolderOpen, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BrandMark } from "@/components/editor/BrandMark";
import { SiteRenderer } from "@/components/renderer/SiteRenderer";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";
import {
  deleteProject,
  downloadText,
  duplicateProject,
  listProjects,
  projectFromJson,
  projectToJson,
  saveProject,
  slugify,
  type Project,
} from "@/lib/projects";
import { useSettings } from "@/lib/settings";

const PREVIEW_WIDTH = 1280;

/** "/projects": every saved project as a card with a live mini preview, plus import / export of .json backups. */
export function ProjectsPage() {
  const t = useT();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [confirm, setConfirm] = useState<Project | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ui = useSettings((s) => s.uiLanguage);

  const refresh = () => listProjects().then(setProjects);
  useEffect(() => {
    void useSettings.persist.rehydrate();
    let alive = true;
    listProjects().then((p) => alive && setProjects(p));
    return () => {
      alive = false;
    };
  }, []);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const project = projectFromJson(await file.text());
      if (!(await saveProject(project))) throw new Error(t("storageBlocked"));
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
            <p className="max-w-sm text-muted-foreground">{t("noProjects")}</p>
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
                  const copy = await duplicateProject(p);
                  if (copy) {
                    toast.success(t("duplicated", { name: copy.name }));
                    void refresh();
                  } else toast.error(t("storageBlocked"));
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
            <DialogDescription>{t("deleteText", { name: confirm?.name ?? "" })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (confirm) await deleteProject(confirm.id);
                setConfirm(null);
                void refresh();
              }}
            >
              <Trash2 /> {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
      <button type="button" onClick={onOpen} className="block w-full text-start focus-visible:outline-none" aria-label={`${t("open")} ${project.name}`}>
        <div ref={frameRef} className="relative aspect-[16/10] overflow-hidden border-b bg-white" aria-hidden>
          <div className="pointer-events-none absolute top-0 start-0 origin-top-left" style={{ width: PREVIEW_WIDTH, transform: `scale(${scale})` }} inert>
            <SiteRenderer site={project.site} animated={false} />
          </div>
        </div>
      </button>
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
