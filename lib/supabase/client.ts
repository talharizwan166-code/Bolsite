"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from "./env";

let client: SupabaseClient | null = null;

/**
 * The browser Supabase client (one per tab). Uses the user's session from cookies, so RLS applies.
 * Returns null in local-only mode (Supabase not configured).
 */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (!supabaseConfigured()) return null;
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
