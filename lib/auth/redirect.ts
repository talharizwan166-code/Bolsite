/**
 * Where to send the user after signing in. Only same-site paths are allowed, so a crafted
 * `?next=https://evil.example` or `//evil.example` link cannot turn the login flow into an open redirect.
 */
export function safeNext(next: string | null | undefined, fallback = "/editor"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // Control characters (e.g. tabs or newlines that browsers strip) could smuggle a scheme-relative URL.
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}

/** The URL Supabase sends the user back to from the magic-link email or Google. */
export function callbackUrl(origin: string, next: string): string {
  const url = new URL("/auth/callback", origin);
  if (next !== "/editor") url.searchParams.set("next", next);
  return url.toString();
}
