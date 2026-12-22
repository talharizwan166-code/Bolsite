"use client";

import { Copy, Download, FileCode2, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildExportHtml } from "@/lib/export";
import { useT } from "@/lib/i18n";
import { downloadText, slugify } from "@/lib/projects";
import { useEditorStore } from "@/lib/store";
import { useProjectStore } from "@/lib/use-project-sync";

/** Export: builds the static HTML when opened, then Download (.html file) or Copy HTML. */
export function ExportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const site = useEditorStore((s) => s.site);
  const [html, setHtml] = useState<string | null>(null);
  // Published project: the exported page's contact form posts to the live site's API instead of mailto:.
  const liveSlug = useProjectStore((s) => (s.project?.publish?.published ? s.project.publish.slug : null));

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const formEndpoint = liveSlug ? `${window.location.origin}/api/public/sites/${liveSlug}/submissions` : null;
    buildExportHtml(site, { formEndpoint })
      .then((h) => alive && setHtml(h))
      .catch((err) => {
        console.error("[export]", err);
        toast.error(t("exportFailed"));
      });
    return () => {
      alive = false;
      setHtml(null);
    };
  }, [open, site, t, liveSlug]);

  const copy = async () => {
    if (!html) return;
    try {
      await navigator.clipboard.writeText(html);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("exportTitle")}</DialogTitle>
          <DialogDescription>{t("exportText")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand/12 text-brand">
            <FileCode2 className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{slugify(site.name)}.html</p>
            <p className="text-xs text-muted-foreground" data-testid="export-size">
              {html ? t("exportSize", { size: (new Blob([html]).size / 1024).toFixed(1) }) : t("exportBuilding")}
            </p>
          </div>
          {!html && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" disabled={!html} onClick={copy}>
            <Copy /> {t("copyHtml")}
          </Button>
          <Button
            disabled={!html}
            className="bg-brand-fill text-brand-foreground hover:bg-brand-fill/85"
            onClick={() => html && downloadText(`${slugify(site.name)}.html`, html, "text/html")}
          >
            <Download /> {t("downloadHtml")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
