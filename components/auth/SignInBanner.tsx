"use client";

import { CloudUpload, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth/use-auth";
import { useT } from "@/lib/i18n";

const KEY = "bolsite:hide-signin-banner";

// "Dismissed" lives in sessionStorage; this tiny store lets React read it without a setState-in-effect.
const listeners = new Set<() => void>();
function readDismissed() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
function dismiss() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage blocked: the banner comes back on reload, which is fine.
  }
  dismissedInMemory = true;
  listeners.forEach((l) => l());
}
let dismissedInMemory = false;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** A slim strip under the top bar for signed-out users. Dismissed for the rest of the browser session. */
export function SignInBanner() {
  const { status } = useAuth();
  const t = useT();
  // Server snapshot = hidden, so SSR and hydration match.
  const hidden = useSyncExternalStore(subscribe, () => dismissedInMemory || readDismissed(), () => true);

  if (status !== "signed-out" || hidden) return null;
  return (
    <div className="flex shrink-0 items-center gap-2 border-b bg-brand/8 px-4 py-1.5 text-xs" role="note" data-testid="signin-banner">
      <CloudUpload className="size-3.5 shrink-0 text-brand" aria-hidden />
      <Link href="/login" className="truncate font-medium underline-offset-2 hover:underline">
        {t("signInBanner")}
      </Link>
      <button
        type="button"
        aria-label={t("dismiss")}
        className="ms-auto grid size-6 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={dismiss}
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
