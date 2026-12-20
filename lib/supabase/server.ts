import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from "./env";

/**
 * Supabase client for Server Components, Route Handlers and Server Functions, acting as the signed-in user
 * (cookie session, so RLS applies). Create a new one per request. Returns null in local-only mode.
 *
 * Server Components cannot set cookies; that is fine because proxy.ts refreshes the session on every request.
 */
export async function getSupabaseServer(): Promise<SupabaseClient | null> {
  if (!supabaseConfigured()) return null;
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: ignored, proxy.ts writes the refreshed cookies instead.
        }
      },
    },
  });
}

/** The signed-in user (verified with Supabase Auth, not just read from the cookie), or null. */
export async function getCurrentUser() {
  const supabase = await getSupabaseServer();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}
