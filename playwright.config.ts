import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3000);

export default defineConfig({
  testDir: "tests/e2e",
  // Compile every route once before the tests (see global-setup.ts), so first-compile time never counts as a failure.
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 60_000,
  // The dev server compiles on demand and is shared by all workers; on a slow machine many parallel browsers
  // starve it and unrelated tests time out at random. 2 workers is reliable here; override with PW_WORKERS.
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 2,
  // No retries: a test that needs a retry is reported as failing, not hidden.
  retries: 0,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.BASE_URL ?? `http://localhost:${PORT}`,
    // Uses the locally installed Google Chrome, so no browser download is needed.
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    navigationTimeout: 60_000,
  },
  webServer: process.env.BASE_URL
    ? undefined
    : { command: `npm run dev -- -p ${PORT}`, port: PORT, reuseExistingServer: true, timeout: 180_000 },
});
