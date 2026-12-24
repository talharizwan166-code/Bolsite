import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Opt-in live scripts (real network calls). Never part of `npm test`. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: { include: ["scripts/eval-agent.ts"], environment: "node", testTimeout: 0, hookTimeout: 0, reporters: ["verbose"], silent: false, disableConsoleIntercept: true },
});
