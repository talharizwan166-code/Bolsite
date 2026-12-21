"use client";

import { Check, Copy, ExternalLink, Globe, Loader2, LogIn, Rocket, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useT, type UIKey } from "@/lib/i18n";
import { checkSlugRemote, publicUrl, publishRemote, unpublishRemote, type SlugAvailability } from "@/lib/publish-client";
import { liveState } from "@/lib/publish-state";
import { checkSlug, normalizeSlugInput, suggestSlug } from "@/lib/slug";
import { useEditorStore } from "@/lib/store";
import { saveNow, useProjectStore } from "@/lib/use-project-sync";
import { cn } from "@/lib/utils";

const CHECK_DELAY_MS = 350;

const REASON_TEXT: Record<string, UIKey> = {
  short: "slugShort",
  long: "slugLong",
  format: "slugFormat",
  reserved: "slugReserved",
  taken: "slugTaken",
};

/**
 * Publish dialog. Signed in (cloud project): choose the address, see availability live, Publish / Update live
 * site / Unpublish, copy or open the public link. Logged out (local project): explains that publishing needs
 * an account and links to sign-in.
 */
export function PublishDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const cloud = useProjectStore((s) => s.repo.kind === "cloud");
  const projectId = useProjectStore((s) => s.project?.id);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" data-testid="publish-dialog">
        {/* Remount per open (and per project) so the address field starts from the saved slug or a suggestion. */}
        {open && (cloud && projectId ? <PublishForm key={projectId} projectId={projectId} /> : <SignInToPublish />)}
      </DialogContent>
    </Dialog>
  );
}

function SignInToPublish() {
  const t = useT();
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("signInToPublishTitle")}</DialogTitle>
        <DialogDescription>{t("signInToPublishText")}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Link href="/login" className={cn(buttonVariants(), "bg-brand-fill text-brand-foreground hover:bg-brand-fill/85")}>
          <LogIn /> {t("signIn")}
        </Link>
      </DialogFooter>
    </>
  );
}

function PublishForm({ projectId }: { projectId: string }) {
  const t = useT();
  const publish = useProjectStore((s) => s.project?.publish);
  const site = useEditorStore((s) => s.site);
  const [slug, setSlug] = useState(() => publish?.slug ?? suggestSlug(site.name));
  const [remote, setRemote] = useState<{ slug: string; result: SlugAvailability | null } | null>(null);
  const [busy, setBusy] = useState<"publish" | "unpublish" | null>(null);

  const local = checkSlug(slug);
  const isCurrent = publish?.slug === slug; // its own address is always fine
  // Live availability check, debounced. The answer is kept with the slug it belongs to.
  useEffect(() => {
    if (!local.ok || isCurrent) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void checkSlugRemote(slug, projectId, controller.signal).then((result) => {
        if (!controller.signal.aborted) setRemote({ slug, result });
      });
    }, CHECK_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [slug, projectId, local.ok, isCurrent]);

  const check: { state: "ok" | "bad" | "checking" | "error"; text: string } = !local.ok
    ? { state: "bad", text: t(REASON_TEXT[local.reason]) }
    : isCurrent
      ? { state: "ok", text: t("slugAvailable") }
      : remote?.slug !== slug
        ? { state: "checking", text: t("slugChecking") }
        : remote.result === null
          ? { state: "error", text: t("slugCheckFailed") }
          : remote.result.available
            ? { state: "ok", text: t("slugAvailable") }
            : { state: "bad", text: t(REASON_TEXT[remote.result.reason]) };

  const state = liveState(publish, site);
  const live = publish?.published && publish.slug;

  const onPublish = async () => {
    setBusy("publish");
    try {
      // Publishing copies the SAVED site, so save the latest edits first.
      await saveNow();
      if (useProjectStore.getState().status !== "saved") {
        toast.error(t("publishNotSaved"));
        return;
      }
      const wasLive = state !== "unpublished";
      const result = await publishRemote(projectId, slug);
      if (result.ok) toast.success(t(wasLive ? "updatedToast" : "publishedToast"));
      else if (result.reason === "taken") setRemote({ slug, result: { available: false, reason: "taken" } });
      else toast.error(t("publishFailed", { message: result.message }));
    } finally {
      setBusy(null);
    }
  };

  const onUnpublish = async () => {
    setBusy("unpublish");
    const result = await unpublishRemote(projectId);
    setBusy(null);
    if (result.ok) toast.success(t("unpublishedToast"));
    else toast.error(t("publishFailed", { message: result.message }));
  };

  const url = live ? publicUrl(publish.slug!) : null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("publishTitle")}</DialogTitle>
        <DialogDescription>{t("publishText")}</DialogDescription>
      </DialogHeader>

      <div className="space-y-2">
        <label htmlFor="publish-slug" className="text-sm font-medium">
          {t("siteAddress")}
        </label>
        <div dir="ltr" className="flex items-center rounded-lg border bg-background/60 ps-3 focus-within:ring-2 focus-within:ring-ring">
          <span className="shrink-0 text-sm text-muted-foreground select-none">{typeof window === "undefined" ? "" : window.location.host}/s/</span>
          <Input
            id="publish-slug"
            value={slug}
            onChange={(e) => setSlug(normalizeSlugInput(e.target.value))}
            spellCheck={false}
            autoComplete="off"
            maxLength={40}
            aria-describedby="publish-slug-status"
            aria-invalid={check.state === "bad"}
            className="border-0 bg-transparent ps-0.5 shadow-none focus-visible:ring-0"
          />
        </div>
        <p
          id="publish-slug-status"
          data-testid="slug-status"
          data-state={check.state}
          aria-live="polite"
          className={cn(
            "flex items-center gap-1.5 text-xs",
            check.state === "ok" && "text-emerald-600 dark:text-emerald-400",
            check.state === "bad" && "text-destructive",
            (check.state === "checking" || check.state === "error") && "text-muted-foreground",
          )}
        >
          {check.state === "ok" && <Check className="size-3.5" aria-hidden />}
          {check.state === "bad" && <X className="size-3.5" aria-hidden />}
          {check.state === "checking" && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {check.text}
        </p>
        <p className="text-xs text-muted-foreground">{t("slugHint")}</p>
      </div>

      {url && (
        <div className="space-y-2 rounded-lg border bg-muted/40 p-3" data-testid="public-link">
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <Globe className="size-3.5" aria-hidden /> {t("publicLink")}
          </p>
          <div className="flex items-center gap-2">
            <code dir="ltr" className="min-w-0 flex-1 truncate text-sm">
              {url}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(url).then(() => toast.success(t("linkCopied")));
              }}
            >
              <Copy /> {t("copyLink")}
            </Button>
            <a href={url} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ExternalLink /> {t("openLink")}
            </a>
          </div>
        </div>
      )}

      <DialogFooter className="gap-2">
        {live && (
          <Button variant="outline" disabled={busy !== null} onClick={() => void onUnpublish()} className="sm:me-auto">
            {busy === "unpublish" && <Loader2 className="animate-spin" />} {t("unpublish")}
          </Button>
        )}
        <Button
          disabled={busy !== null || check.state !== "ok" || (state === "live" && isCurrent)}
          onClick={() => void onPublish()}
          className="bg-brand-fill text-brand-foreground hover:bg-brand-fill/85"
        >
          {busy === "publish" ? <Loader2 className="animate-spin" /> : <Rocket />} {t(live ? "updateLive" : "publishNow")}
        </Button>
      </DialogFooter>
    </>
  );
}
