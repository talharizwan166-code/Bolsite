"use client";

import { useEditorStore } from "@/lib/store";
import { sendCommand, type AgentOutcome } from "@/lib/use-agent";
import { projectReady } from "@/lib/use-project-sync";
import { usePipeline } from "@/lib/voice/pipeline";

export const MAX_COMMAND_LENGTH = 500;

/**
 * The one entry point for running a command, typed, spoken or clicked (examples, answer chips).
 * Shows it as pending in the log and times it in the pipeline: spoken commands continue the run the mic
 * started, everything else starts a new run at "Thinking".
 */
export async function runCommand(command: string, { spoken = false } = {}): Promise<AgentOutcome> {
  const pipeline = usePipeline.getState();
  const store = useEditorStore.getState();
  const text = command.trim().slice(0, MAX_COMMAND_LENGTH);
  if (!text || store.thinking) {
    if (spoken) pipeline.cancel();
    return "skipped";
  }
  if (spoken) pipeline.mark("thinking");
  else pipeline.begin("typed", "thinking");
  store.setPendingCommand(text);
  // Spoken right after opening the editor: wait until the saved project is open, or it would replace this edit.
  await projectReady();
  const outcome = await sendCommand(text);
  useEditorStore.getState().setPendingCommand(null);
  if (outcome === "skipped") pipeline.cancel();
  else pipeline.finish(outcome !== "error");
  return outcome;
}
