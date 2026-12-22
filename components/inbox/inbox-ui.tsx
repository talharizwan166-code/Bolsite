"use client";

import type { SubmissionStatus } from "@/lib/inbox";
import { useT, type UIKey } from "@/lib/i18n";
import type { SubmissionKind } from "@/lib/submission-schema";
import { cn } from "@/lib/utils";

/** Small shared bits of the Inbox UI. */

export const KIND_LABEL: Record<SubmissionKind, UIKey> = { contact: "kindContact", order: "kindOrder", booking: "kindBooking" };

export const STATUS_LABEL: Record<SubmissionStatus, UIKey> = {
  new: "statusNew",
  read: "statusRead",
  done: "statusDone",
  spam: "statusSpam",
  confirmed: "statusConfirmed",
  cancelled: "statusCancelled",
};

const STATUS_CLASS: Record<SubmissionStatus, string> = {
  new: "bg-brand-fill text-brand-foreground",
  read: "bg-muted text-muted-foreground",
  done: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300",
  spam: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  confirmed: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-destructive/12 text-destructive",
};

export function StatusPill({ status }: { status: SubmissionStatus }) {
  const t = useT();
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS_CLASS[status])}>{t(STATUS_LABEL[status])}</span>;
}

/** Date/time in the editor's language, Pakistan time. */
export function formatWhen(ms: number, ui: "en" | "ur", style: "short" | "long" = "short"): string {
  return new Intl.DateTimeFormat(ui === "ur" ? "ur-PK" : "en-GB", {
    dateStyle: style === "long" ? "medium" : "short",
    timeStyle: "short",
    timeZone: "Asia/Karachi",
  }).format(ms);
}
