"use client";

import { ArrowLeft, Loader2, Mail, MailCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/editor/BrandMark";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AuthProviders } from "@/lib/auth/providers";
import { callbackUrl } from "@/lib/auth/redirect";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** providers = null while the server part is still streaming in (the prerendered shell). */
type Props = { next: string; providers: AuthProviders | null; error: string | null };

/** /login: magic link by email, plus Google when it is enabled in Supabase. */
export function LoginForm({ next, providers, error }: Props) {
  const t = useT();
  const ui = useSettings((s) => s.uiLanguage);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [message, setMessage] = useState<string | null>(error === "link" ? t("loginErrorLink") : null);

  useEffect(() => {
    void useSettings.persist.rehydrate();
  }, []);

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (!EMAIL.test(address)) return setMessage(t("invalidEmail"));
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setState("sending");
    setMessage(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: callbackUrl(window.location.origin, next), shouldCreateUser: true },
    });
    if (error) {
      setState("idle");
      setMessage(t("loginErrorSend", { message: error.message }));
    } else setState("sent");
  };

  const google = async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callbackUrl(window.location.origin, next) } });
    if (error) setMessage(t("loginErrorSend", { message: error.message }));
  };

  return (
    <div dir={ui === "ur" ? "rtl" : "ltr"} lang={ui} className="grid min-h-dvh place-items-center bg-background px-5 py-12 text-foreground">
      <main className="w-full max-w-sm" data-ready={providers ? "" : undefined}>
        <Link href="/" aria-label="BolSite home" className="mb-8 inline-flex">
          <BrandMark />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{t("loginTitle")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("loginText")}</p>

        {message && (
          <p role="alert" className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {message}
          </p>
        )}

        {providers && !providers.configured ? (
          <p className="mt-6 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground" data-testid="auth-not-configured">
            {t("authNotConfigured")}
          </p>
        ) : state === "sent" ? (
          <div className="mt-8 rounded-xl border bg-card p-5" role="status">
            <MailCheck className="size-6 text-brand" aria-hidden />
            <h2 className="mt-3 font-medium">{t("checkEmail")}</h2>
            <p className="mt-1 text-sm text-muted-foreground" dir="auto">
              {t("checkEmailText", { email: email.trim() })}
            </p>
            <Button variant="link" className="mt-2 h-auto px-0" onClick={() => setState("idle")}>
              {t("useAnotherEmail")}
            </Button>
          </div>
        ) : (
          <>
            <form onSubmit={sendLink} className="mt-8 grid gap-3" noValidate>
              <label htmlFor="email" className="text-sm font-medium">
                {t("emailLabel")}
              </label>
              <Input
                id="email"
                type="email"
                dir="ltr"
                autoComplete="email"
                inputMode="email"
                required
                placeholder={t("emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10"
              />
              <Button type="submit" disabled={state === "sending" || !providers} className="h-10 bg-brand-fill text-brand-foreground hover:bg-brand-fill/85">
                {state === "sending" ? <Loader2 className="animate-spin" /> : <Mail />}
                {state === "sending" ? t("sendingLink") : t("sendLink")}
              </Button>
            </form>
            {providers?.google && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
                  <span className="h-px flex-1 bg-border" />
                  {t("or")}
                  <span className="h-px flex-1 bg-border" />
                </div>
                <Button variant="outline" className="h-10 w-full" onClick={() => void google()}>
                  <GoogleIcon /> {t("continueGoogle")}
                </Button>
              </>
            )}
          </>
        )}

        <div className="mt-10 border-t pt-5">
          <Link href="/editor" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}>
            <ArrowLeft className="[&:dir(rtl)]:rotate-180" /> {t("continueLocal")}
          </Link>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("localNote")}{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
              Privacy
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.7-4.9H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.4a7.2 7.2 0 0 1 0-4.7V6.6H1.3a12 12 0 0 0 0 10.8l4-3Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}
