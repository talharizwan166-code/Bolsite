"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchNotifySettings, setNotifyEmail, type NotifySetting } from "@/lib/inbox";
import { useT } from "@/lib/i18n";
import { getSupabaseBrowser } from "@/lib/supabase/client";

/** Per-project switch: email me when a message arrives (projects.notify_email, on by default). */
export function EmailSettingsDialog({ open, onOpenChange, email }: { open: boolean; onOpenChange: (o: boolean) => void; email: string }) {
  const t = useT();
  const [settings, setSettings] = useState<NotifySetting[] | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!open || !supabase) return;
    let alive = true;
    fetchNotifySettings(supabase)
      .then((s) => alive && setSettings(s))
      .catch(() => alive && setSettings([]));
    return () => {
      alive = false;
    };
  }, [open]);

  const toggle = async (id: string, on: boolean) => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setSettings((s) => s?.map((p) => (p.id === id ? { ...p, notifyEmail: on } : p)) ?? s);
    const ok = await setNotifyEmail(supabase, id, on).catch(() => false);
    if (!ok) {
      setSettings((s) => s?.map((p) => (p.id === id ? { ...p, notifyEmail: !on } : p)) ?? s);
      toast.error(t("settingFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="email-settings">
        <DialogHeader>
          <DialogTitle>{t("emailSettings")}</DialogTitle>
          <DialogDescription>
            {(() => {
              // The address sits inside the translated sentence; split around it so it can be styled (and kept LTR).
              const [before, after = ""] = t("emailSettingsText", { email: "\u0000" }).split("\u0000");
              return (
                <>
                  {before}
                  <span dir="ltr" className="font-medium text-foreground">
                    {email}
                  </span>
                  {after}
                </>
              );
            })()}
          </DialogDescription>
        </DialogHeader>
        {settings === null ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : settings.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("emailSettingsNone")}</p>
        ) : (
          <ul className="-mx-2 max-h-80 overflow-y-auto">
            {settings.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/60">
                  <input
                    type="checkbox"
                    checked={p.notifyEmail}
                    onChange={(e) => void toggle(p.id, e.target.checked)}
                    className="size-4 accent-[var(--brand-fill)]"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm" dir="auto">
                    {p.name}
                  </span>
                  {!p.published && <span className="text-xs text-muted-foreground">{t("notPublishedYet")}</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
