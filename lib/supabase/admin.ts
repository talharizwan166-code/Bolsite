import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./env";

let admin: SupabaseClient | null = null;

/**
 * Service-role Supabase client: bypasses RLS. SERVER ONLY ("server-only" makes a client import a build error).
 * Use it only where the request itself is checked first (public form submissions, published-site reads).
 * Throws when the key is missing so a misconfiguration is loud, never silently "works" with less access.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !key) throw new Error("Supabase admin is not configured (SUPABASE_SERVICE_ROLE_KEY missing).");
  admin ??= createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

export function supabaseAdminConfigured(): boolean {
  return Boolean(SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
