"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { getSupabaseBrowser } from "@/lib/supabase/client";

export type AuthUser = { id: string; email: string };
export type AuthStatus = "loading" | "signed-in" | "signed-out" | "local-only";

type AuthState = { status: AuthStatus; user: AuthUser | null };

/** Who is signed in, for client components. "local-only" = Supabase is not configured, sign-in is hidden. */
export const useAuthStore = create<AuthState>(() => ({ status: "loading", user: null }));

let started = false;

/** Starts listening to Supabase auth once per tab (idempotent; safe under StrictMode). */
export function startAuthListener() {
  if (started) return;
  started = true;
  const supabase = getSupabaseBrowser();
  if (!supabase) {
    useAuthStore.setState({ status: "local-only", user: null });
    return;
  }
  const set = (u: { id: string; email?: string } | null | undefined) =>
    useAuthStore.setState(u ? { status: "signed-in", user: { id: u.id, email: u.email ?? "" } } : { status: "signed-out", user: null });
  // getUser() checks the token with Supabase (getSession() alone trusts the cookie).
  supabase.auth
    .getUser()
    .then(({ data }) => set(data.user))
    .catch(() => set(null));
  supabase.auth.onAuthStateChange((_event, session) => set(session?.user));
}

export function useAuth() {
  useEffect(startAuthListener, []);
  return useAuthStore();
}

export async function signOut() {
  const supabase = getSupabaseBrowser();
  if (!supabase) return;
  await supabase.auth.signOut();
  useAuthStore.setState({ status: "signed-out", user: null });
}
