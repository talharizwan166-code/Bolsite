"use client";

import { CloudUpload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { localRepo, repoFor } from "@/lib/active-repo";
import { useAuth } from "@/lib/auth/use-auth";
import { useT } from "@/lib/i18n";
import { offerKey, uploadLocalProjects } from "@/lib/upload-local";
import type { Project } from "@/lib/projects";

/**
 * After signing in, offer once per account (per browser) to copy the projects saved in this browser to the
 * account. "Not now" also counts as answered; the local copies are never deleted.
 */
export function UploadLocalOffer({ onUploaded }: { onUploaded?: () => void }) {
  const { status, user } = useAuth();
  const [local, setLocal] = useState<Project[]>([]);
  const [busy, setBusy] = useState(false);
  const t = useT();

  useEffect(() => {
    if (status !== "signed-in" || !user) return;
    if (localStorage.getItem(offerKey(user.id))) return;
    let alive = true;
    void localRepo.list().then((projects) => {
      if (!alive) return;
      if (projects.length === 0) localStorage.setItem(offerKey(user.id), "nothing");
      else setLocal(projects);
    });
    return () => {
      alive = false;
    };
  }, [status, user]);

  if (status !== "signed-in" || !user || local.length === 0) return null;

  const close = (answer: string) => {
    localStorage.setItem(offerKey(user.id), answer);
    setLocal([]);
  };

  const upload = async () => {
    setBusy(true);
    const done = await uploadLocalProjects(local, repoFor("signed-in"));
    setBusy(false);
    close("uploaded");
    const message = t("uploadedLocal", { n: done, total: local.length });
    if (done === local.length) toast.success(message);
    else toast.error(message);
    onUploaded?.();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close("dismissed")}>
      <DialogContent className="sm:max-w-md" data-testid="upload-local-offer">
        <DialogHeader>
          <DialogTitle>{local.length === 1 ? t("uploadLocalTitleOne") : t("uploadLocalTitle", { n: local.length })}</DialogTitle>
          <DialogDescription>{t("uploadLocalText")}</DialogDescription>
        </DialogHeader>
        <ul className="max-h-40 list-disc overflow-auto ps-5 text-sm text-muted-foreground">
          {local.map((p) => (
            <li key={p.id} dir="auto">
              {p.name}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => close("dismissed")}>
            {t("notNow")}
          </Button>
          <Button disabled={busy} onClick={() => void upload()} className="bg-brand-fill text-brand-foreground hover:bg-brand-fill/85">
            <CloudUpload /> {t("uploadLocal")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
