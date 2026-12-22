"use client";

import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { useAuthStore } from "@/lib/auth/use-auth";
import { fetchUnreadCount } from "@/lib/inbox";
import { getSupabaseBrowser } from "@/lib/supabase/client";

/**
 * New submissions without reload. ONE Supabase Realtime channel per tab (postgres_changes on submissions;
 * Realtime applies the same RLS, so an owner only hears about their own projects), shared by every
 * listener. Fallbacks: polling every 60 s and a refresh when the tab becomes visible again.
 */

export const POLL_MS = 60_000;

type Listener = () => void;
const listeners = new Set<Listener>();
let channel: RealtimeChannel | null = null;
let poll: ReturnType<typeof setInterval> | null = null;

const notifyAll = () => listeners.forEach((l) => l());
const onVisible = () => {
  if (document.visibilityState === "visible") notifyAll();
};

function start() {
  const supabase = getSupabaseBrowser();
  if (!supabase) return;
  channel = supabase
    .channel("bolsite-inbox")
    .on("postgres_changes", { event: "*", schema: "public", table: "submissions" }, notifyAll)
    .subscribe();
  poll = setInterval(notifyAll, POLL_MS);
  document.addEventListener("visibilitychange", onVisible);
}

function stop() {
  const supabase = getSupabaseBrowser();
  if (channel && supabase) void supabase.removeChannel(channel);
  channel = null;
  if (poll) clearInterval(poll);
  poll = null;
  document.removeEventListener("visibilitychange", onVisible);
}

/** Calls `onChange` whenever submissions may have changed, while signed in. */
export function useInboxLive(onChange: () => void) {
  const signedIn = useAuthStore((s) => s.status === "signed-in");
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => {
    if (!signedIn) return;
    const listener = () => latest.current();
    listeners.add(listener);
    if (listeners.size === 1) start();
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) stop();
    };
  }, [signedIn]);
}

/** Unread ("new") submissions across the owner's projects, for the top-bar badge. null = unknown / signed out. */
export const useUnreadStore = create<{ unread: number | null }>(() => ({ unread: null }));

export async function refreshUnread() {
  const supabase = getSupabaseBrowser();
  if (!supabase || useAuthStore.getState().status !== "signed-in") return useUnreadStore.setState({ unread: null });
  try {
    useUnreadStore.setState({ unread: await fetchUnreadCount(supabase) });
  } catch {
    // Keep the last known count; the next poll tries again.
  }
}

/** Keeps the unread count fresh (Realtime + polling) and returns it. */
export function useUnreadCount(): number | null {
  const status = useAuthStore((s) => s.status);
  useInboxLive(refreshUnread);
  useEffect(() => {
    void refreshUnread();
  }, [status]);
  return useUnreadStore((s) => s.unread);
}
