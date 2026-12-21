"use client";

import { FolderOpen, LogIn, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { signOut, useAuth } from "@/lib/auth/use-auth";
import { useT } from "@/lib/i18n";
import { saveNow } from "@/lib/use-project-sync";
import { cn } from "@/lib/utils";

/**
 * Top-bar account control. Signed in: an avatar that opens email, My projects, Sign out.
 * Signed out: a "Sign in" link. Local-only mode (Supabase not configured): nothing.
 */
export function UserMenu({ compact = false }: { compact?: boolean }) {
  const { status, user } = useAuth();
  const t = useT();
  const router = useRouter();

  if (status === "loading" || status === "local-only") return null;

  if (status === "signed-out" || !user) {
    return (
      <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))} data-testid="sign-in-link">
        <LogIn /> <span className={cn(compact && "sr-only")}>{t("signIn")}</span>
      </Link>
    );
  }

  const initial = (user.email[0] ?? "?").toUpperCase();
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={t("account")} data-testid="user-menu" className="rounded-full">
            <span className="grid size-6 place-items-center rounded-full bg-brand-fill text-[11px] font-semibold text-brand-foreground">{initial}</span>
          </Button>
        }
      />
      <PopoverContent align="end" className="flex w-64 flex-col gap-1 p-2">
        <div className="px-2 pt-1 pb-2">
          <PopoverTitle className="text-xs font-normal text-muted-foreground">{t("signedInAs")}</PopoverTitle>
          <p className="truncate text-sm font-medium" dir="ltr" title={user.email}>
            {user.email}
          </p>
        </div>
        <Link href="/projects" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "justify-start")}>
          <FolderOpen /> {t("myProjects")}
        </Link>
        <Button
          variant="ghost"
          size="sm"
          className="justify-start"
          onClick={async () => {
            await saveNow(); // flush a pending cloud save while the session still exists
            await signOut();
            toast.success(t("signedOut"));
            router.refresh();
          }}
        >
          <LogOut className="[&:dir(rtl)]:rotate-180" /> {t("signOut")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
