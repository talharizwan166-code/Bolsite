"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { historyResult } from "@/lib/context";
import { useEditorStore } from "@/lib/store";
import type { AgentAction, Clarification } from "@/lib/tools";

type AgentOk = { operations: AgentAction[]; message: string; clarification?: Clarification; meta?: { ms: number; rounds: number } };
type AgentErr = { error: string; code?: string; retryAfter?: number | null; details?: string[] };

/** What happened to a command: edits applied, a question asked, nothing applied (error), or not sent (busy/empty). */
export type AgentOutcome = "applied" | "question" | "error" | "skipped";

/**
 * Send a command to /api/agent and apply the result.
 * Edits are applied with store.applyOperations (re-validated on the client, one undo step per run of edits);
 * an `undo` action calls store.undo(). One command at a time: returns "skipped" if the agent is already busy.
 */
export function useAgent() {
  const thinking = useEditorStore((s) => s.thinking);
  const send = useCallback((command: string) => sendCommand(command), []);
  return { send, thinking };
}

/** Send one command to the agent and apply the result (see useAgent). Safe to call from anywhere on the client. */
export async function sendCommand(command: string): Promise<AgentOutcome> {
  const store = useEditorStore.getState();
  if (store.thinking) return "skipped";
  const text = command.trim();
  if (!text) return "skipped";

  store.setThinking(true);
  try {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        command: text,
        site: store.site,
        selectedSectionId: undefined, // click-to-select arrives in Week 6
        lastEditedSectionId: store.site.sections.some((s) => s.id === store.lastEditedSectionId) ? store.lastEditedSectionId : null,
        history: store.recentCommands,
      }),
    });
    const data = (await res.json().catch(() => ({ error: `Server error (${res.status})` }))) as AgentOk | AgentErr;

    if (!res.ok || "error" in data) {
      const err = data as AgentErr;
      const message = err.error ?? `Server error (${res.status})`;
      store.addLog(text, "error", message);
      if (res.status === 429) toast.warning(message, { id: "agent-rate" });
      else toast.error(friendly(res.status, message), { id: "agent-error" });
      return "error";
    }

    if (data.clarification) {
      // The agent asked instead of guessing: show the options as chips; clicking one sends it as the next command.
      const { question, options } = data.clarification;
      store.pushCommand({ command: text, result: historyResult({ clarification: data.clarification }) });
      store.addLog(text, "question", question, options);
      return "question";
    }
    const ok = applyActions(text, data);
    if (ok) store.pushCommand({ command: text, result: historyResult({ actions: data.operations }) });
    else toast.error("That edit didn't fit your site, so nothing changed. Try saying it another way.", { id: "agent-error" });
    return ok ? "applied" : "error";
  } catch {
    store.addLog(text, "error", "Network error: could not reach the server.");
    toast.error("Can't reach BolSite's server. Check your connection and try again.", { id: "agent-error" });
    return "error";
  } finally {
    useEditorStore.getState().setThinking(false);
  }
}

/** A user-facing message: server errors are already plain sentences; anything unexpected gets a generic line. */
function friendly(status: number, message: string): string {
  if (status >= 500 && !/GROQ_API_KEY|AI|server/i.test(message)) return "Something went wrong on the server. Please try again.";
  return message.length > 160 ? `${message.slice(0, 157)}…` : message;
}

/** Apply actions in order: consecutive edits form ONE history step; `undo` steps back through history. */
function applyActions(command: string, { operations, message, meta }: AgentOk): boolean {
  const store = useEditorStore.getState();
  const detail = meta ? `${message} · ${(meta.ms / 1000).toFixed(1)} s` : message;

  if (operations.length === 0) {
    store.addLog(command, "error", "The agent returned no edits.");
    return false;
  }

  let batch: AgentAction[] = [];
  let ok = true;
  let logged = false;
  const flush = () => {
    if (!batch.length || !ok) return;
    const result = useEditorStore.getState().applyOperations(batch, command, detail);
    logged = true;
    ok = result.ok;
    batch = [];
  };

  for (const action of operations) {
    if (action.op !== "undo") {
      batch.push(action);
      continue;
    }
    flush();
    if (!ok) return false;
    if (!useEditorStore.getState().canUndo) {
      store.addLog(command, "error", "Nothing to undo.");
      return false;
    }
    useEditorStore.getState().undo();
  }
  flush();
  if (!logged && ok) store.addLog(command, "ok", detail);
  return ok;
}
