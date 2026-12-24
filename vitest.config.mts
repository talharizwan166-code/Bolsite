import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // Unit tests run server modules directly; the real build still enforces "server-only".
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // `npm run test:coverage`: the logic in lib/. Left out: code that only runs in a real browser or inside Next.js
    // (React hooks, microphone, CSSOM, next/font, cookies), which the Playwright tests exercise instead.
    coverage: {
      include: ["lib/**/*.ts"],
      exclude: [
        "lib/**/use-*.ts",
        "lib/voice/use*.ts",
        "lib/export-css.ts",
        "lib/dnd-modifiers.ts",
        "lib/fonts.ts",
        "lib/settings.ts",
        "lib/site-url.ts",
        "lib/supabase/client.ts",
        "lib/supabase/server.ts",
      ],
      reporter: ["text", "json-summary"],
      thresholds: { lines: 90, statements: 90 },
    },
  },
});
