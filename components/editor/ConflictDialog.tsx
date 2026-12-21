"use client";

import { RefreshCw, Save } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";
import { keepMine, reloadFromStore, useProjectStore } from "@/lib/use-project-sync";

/**
 * Shown when a save finds a newer copy saved elsewhere (another tab or device). Auto-save is paused until the
 * user chooses, so the dialog cannot be dismissed without a choice.
 */
export function ConflictDialog() {
  const open = useProjectStore((s) => s.status === "conflict");
  const [busy, setBusy] = useState(false);
  const t = useT();
  const run = (action: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-md" showCloseButton={false} data-testid="conflict-dialog">
        <DialogHeader>
          <DialogTitle>{t("conflictTitle")}</DialogTitle>
          <DialogDescription>{t("conflictText")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={run(reloadFromStore)}>
            <RefreshCw /> {t("conflictReload")}
          </Button>
          <Button disabled={busy} onClick={run(keepMine)} className="bg-brand-fill text-brand-foreground hover:bg-brand-fill/85">
            <Save /> {t("conflictKeepMine")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
