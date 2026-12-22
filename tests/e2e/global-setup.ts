import { chromium, type FullConfig } from "@playwright/test";

/**
 * Warm the dev server before any test runs: Next compiles each route (server code AND browser chunks) on its
 * first request, which on a slow machine can take longer than a test's assertion timeout. Opening every page
 * once in a real browser here moves that one-time cost out of the tests, so they only time out for real problems.
 */
const PAGES = ["/", "/editor", "/login", "/projects", "/inbox", "/s/warmup-not-a-site"];

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL || process.env.SKIP_WARMUP) return;
  const started = Date.now();
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    for (const path of PAGES) {
      // networkidle = the page's JS chunks have been requested (and so compiled) too.
      await page.goto(new URL(path, baseURL).href, { waitUntil: "networkidle", timeout: 180_000 }).catch(() => {});
    }
  } finally {
    await browser.close();
  }
  console.log(`[e2e] dev server warmed up in ${Math.round((Date.now() - started) / 1000)} s`);
}
