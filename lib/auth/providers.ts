import "server-only";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/env";

export type AuthProviders = { configured: boolean; email: boolean; google: boolean };

/** Reads Supabase Auth's public settings (`external.google`, `external.email`). Pure, so it is unit-tested. */
export function parseAuthSettings(json: unknown): Omit<AuthProviders, "configured"> {
  const external = (json as { external?: Record<string, unknown> } | null)?.external ?? {};
  return { email: external.email !== false, google: external.google === true };
}

/**
 * Which sign-in methods the Supabase project has turned on. Google appears on /login only when it is
 * enabled in the Supabase dashboard. Cached for 5 minutes; any failure falls back to email only.
 */
export async function getAuthProviders(): Promise<AuthProviders> {
  if (!supabaseConfigured()) return { configured: false, email: false, google: false };
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY },
      next: { revalidate: 300 },
    });
    if (!res.ok) throw new Error(String(res.status));
    return { configured: true, ...parseAuthSettings(await res.json()) };
  } catch {
    return { configured: true, email: true, google: false };
  }
}
