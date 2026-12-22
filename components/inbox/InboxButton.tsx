"use client";

import { Inbox } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuthStore } from "@/lib/auth/use-auth";
import { useT } from "@/lib/i18n";
import { useUnreadCount } from "@/lib/use-inbox-live";
import { cn } from "@/lib/utils";

/** Top-bar link to /inbox with the unread count (signed-in users only). Live via Realtime, 60 s polling fallback. */
export function InboxButton() {
  const signedIn = useAuthStore((s) => s.status === "signed-in");
  const unread = useUnreadCount();
  const t = useT();
  if (!signedIn) return null;
  const label = unread ? `${t("inbox")} · ${t("unreadCount", { n: unread })}` : t("inbox");
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link href="/inbox" aria-label={label} data-testid="inbox-button" className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "relative")}>
            <Inbox />
            {unread ? (
              <span
                data-testid="inbox-badge"
                className="absolute -top-0.5 -end-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-fill px-1 text-[10px] leading-none font-semibold text-brand-foreground tabular-nums"
                aria-hidden
              >
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </Link>
        }
      />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
