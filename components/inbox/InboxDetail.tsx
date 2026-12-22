"use client";

import { ArrowLeft, Check, Inbox, Mail, MessageCircle, ShieldAlert, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { senderOf, type InboxItem, type SubmissionStatus } from "@/lib/inbox";
import { useT, type UIKey } from "@/lib/i18n";
import { waLink } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { KIND_LABEL, StatusPill, formatWhen } from "./inbox-ui";

/** Fields shown as sender details or hidden (spam-check fields); everything else is listed generically. */
const KNOWN = new Set(["name", "email", "phone", "message", "kind", "company", "_ts"]);

type Props = {
  item: InboxItem;
  onStatus: (status: SubmissionStatus) => void;
  onDelete: () => void;
  onBack: () => void;
  ui: "en" | "ur";
};

export function InboxDetail({ item, onStatus, onDelete, onBack, ui }: Props) {
  const t = useT();
  const s = senderOf(item);
  const mailto = s.email
    ? `mailto:${encodeURIComponent(s.email)}?subject=${encodeURIComponent(t("replySubject", { site: item.projectName }))}${
        s.message ? `&body=${encodeURIComponent(`\n\n> ${s.message.replace(/\n/g, "\n> ")}`)}` : ""
      }`
    : null;
  const whatsapp = waLink(s.phone, t("waGreeting", { name: s.name, site: item.projectName }));
  const extra = Object.entries(item.data).filter(([k, v]) => !KNOWN.has(k) && (typeof v === "string" || typeof v === "number"));
  const filed = item.status === "done" || item.status === "spam";

  const rows: [UIKey, string, string | null][] = [
    ["fieldName", s.name, null],
    ["fieldEmail", s.email, mailto],
    ["fieldPhone", s.phone, s.phone ? `tel:${s.phone.replace(/[^\d+]/g, "")}` : null],
  ];

  return (
    <article className="flex min-h-0 flex-1 flex-col" data-testid="inbox-detail" aria-label={s.name}>
      <header className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
        <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={onBack} aria-label={t("backToList")}>
          <ArrowLeft className="[&:dir(rtl)]:rotate-180" />
        </Button>
        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{t(KIND_LABEL[item.kind])}</span>
        <StatusPill status={item.status} />
        <span className="truncate text-sm text-muted-foreground" dir="auto">
          {item.projectName}
        </span>
        <time className="ms-auto text-xs text-muted-foreground" dateTime={new Date(item.createdAt).toISOString()}>
          {t("received")} · {formatWhen(item.createdAt, ui, "long")}
        </time>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          {rows
            .filter(([, value]) => value && value !== "—")
            .map(([label, value, href]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{t(label)}</dt>
                <dd className="min-w-0 break-words" dir="auto">
                  {href ? (
                    <a href={href} className="underline-offset-2 hover:underline">
                      {value}
                    </a>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            ))}
          {extra.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground capitalize">{k}</dt>
              <dd className="min-w-0 break-words" dir="auto">
                {String(v)}
              </dd>
            </div>
          ))}
        </dl>
        {s.message && (
          <p className="mt-5 rounded-xl border bg-card px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words" dir="auto" data-testid="inbox-message">
            {s.message}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
        {mailto && (
          <a href={mailto} className={cn(buttonVariants({ size: "sm" }), "bg-brand-fill text-brand-foreground hover:bg-brand-fill/85")}>
            <Mail /> {t("replyEmail")}
          </a>
        )}
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <MessageCircle /> {t("replyWhatsApp")}
          </a>
        )}
        <span className="ms-auto flex flex-wrap gap-1">
          {filed ? (
            <Button variant="ghost" size="sm" onClick={() => onStatus("read")}>
              <Inbox /> {t("backToInbox")}
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => onStatus("done")}>
                <Check /> {t("markDone")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => onStatus("spam")}>
                <ShieldAlert /> {t("markSpam")}
              </Button>
            </>
          )}
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={onDelete}>
            <Trash2 /> {t("delete")}
          </Button>
        </span>
      </footer>
    </article>
  );
}
