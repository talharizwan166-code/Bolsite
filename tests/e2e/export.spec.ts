import { expect, test, type Page } from "@playwright/test";
import { copyFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SHOTS = process.env.SCREENSHOT_DIR;

async function exportSite(page: Page): Promise<{ html: string; file: string }> {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.locator("body").click({ position: { x: 700, y: 30 } });
  await page.keyboard.press("Control+e");
  const dialog = page.getByRole("dialog", { name: "Export your website" });
  await expect(dialog.getByTestId("export-size")).toContainText("KB");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download HTML" }).click();
  const d = await download;
  expect(d.suggestedFilename()).toBe("sugar-and-crumb-bakery.html");
  // Give it a real .html name so it opens like a double-clicked file.
  const file = join(tmpdir(), `bolsite-export-${Date.now()}.html`);
  copyFileSync(await d.path(), file);
  if (process.env.EXPORT_OUT) copyFileSync(file, process.env.EXPORT_OUT); // e.g. to run Lighthouse on it
  return { html: readFileSync(file, "utf8"), file };
}

test("Export downloads one static HTML file that works offline, by double-click, and is responsive", async ({ page, context }) => {
  const { html, file } = await exportSite(page);
  expect(html).not.toMatch(/<script/i);
  expect(html).not.toContain("_next/");
  expect(html).not.toContain("data-section-id");
  expect(html).toContain('action="mailto:hello@sugarandcrumb.pk"');
  expect(html.length).toBeLessThan(150_000);

  // Open it as a local file with the network blocked (no fonts, no images): the layout must still hold.
  const offline = await context.newPage();
  await offline.route("**/*", (route) => (route.request().url().startsWith("file:") ? route.continue() : route.abort()));
  await offline.setViewportSize({ width: 1280, height: 800 });
  await offline.goto(pathToFileURL(file).href);
  const h1 = offline.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText("Baked fresh every morning, with love");
  expect(parseFloat(await h1.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThan(50); // Tailwind CSS applied
  const theme = await offline.locator(".site-root").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(theme).toBe("rgb(255, 247, 250)"); // theme background
  const menuCols = () =>
    offline.locator("#menu ul").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  expect(await menuCols()).toBe(2);
  if (SHOTS) await offline.screenshot({ path: `${SHOTS}/export-desktop.png`, fullPage: false });

  await offline.setViewportSize({ width: 390, height: 800 });
  await expect.poll(menuCols).toBe(1); // responsive: one column on phones
  expect(parseFloat(await h1.evaluate((el) => getComputedStyle(el).fontSize))).toBeLessThan(50);
  if (SHOTS) await offline.screenshot({ path: `${SHOTS}/export-mobile.png` });
});

test("Copy HTML puts the same document on the clipboard", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Export" }).click();
  const dialog = page.getByRole("dialog", { name: "Export your website" });
  await expect(dialog.getByTestId("export-size")).toContainText("KB");
  await dialog.getByRole("button", { name: "Copy HTML" }).click();
  await expect(page.getByText("HTML copied to the clipboard")).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip.startsWith("<!doctype html>")).toBe(true);
  expect(clip).toContain("Baked fresh every morning, with love");
});
