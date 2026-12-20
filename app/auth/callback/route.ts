import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/redirect";
import { getSupabaseServer } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["magiclink", "email", "signup", "invite", "recovery", "email_change"];

/**
 * Supabase sends the user here after the magic link or Google sign-in.
 * - `?code=` (PKCE, the default for @supabase/ssr): exchange it for a session cookie.
 * - `?token_hash=&type=` (if the email template links here directly): verify the one-time token.
 * Then redirect to `next` (same-site paths only), or back to /login with an error.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const fail = (reason: string) => {
    const to = new URL("/login", url.origin);
    to.searchParams.set("error", reason);
    if (next !== "/editor") to.searchParams.set("next", next);
    return NextResponse.redirect(to);
  };

  const supabase = await getSupabaseServer();
  if (!supabase) return fail("not-configured");

  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (providerError) return fail("link");

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    // The usual cause: the link was opened in a different browser than the one that asked for it.
    if (error) return fail("link");
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail("link");
  } else {
    return fail("link");
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
