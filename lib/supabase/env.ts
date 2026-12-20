/**
 * Public Supabase settings. Both values are meant for the browser (the anon key only grants what RLS allows).
 * When they are missing, BolSite runs in local-only mode: no sign-in, projects stay in IndexedDB.
 * Written out in full (not process.env[name]) so Next inlines them into the client bundle.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export function supabaseConfigured(): boolean {
  return SUPABASE_URL.length > 0 && SUPABASE_ANON_KEY.length > 0;
}
