import { expect, test } from "@playwright/test";

const SHOTS = process.env.SCREENSHOT_DIR;

test("editor renders the sample bakery site and toggles mobile width", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/");
  await expect(page).toHaveURL(/\/editor$/);
  // Let React hydrate and the section fade-in finish before interacting or screenshotting
  // (Playwright's screenshot styles would otherwise race hydration).
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);

  const preview = page.getByRole("main", { name: "Site preview" });
  await expect(preview.getByRole("heading", { level: 1 })).toHaveText("Baked fresh every morning, with love");
  await expect(preview.locator("[data-section-id]")).toHaveCount(6);
  await expect(preview.getByText("Strawberry Cream Cake")).toBeVisible();

  const site = preview.locator(".\\@container").first();
  const desktopWidth = (await site.boundingBox())!.width;
  expect(desktopWidth).toBeGreaterThan(900);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-desktop.png` });

  await page.getByRole("radio", { name: "Mobile preview" }).click();
  await expect.poll(async () => (await site.boundingBox())!.width).toBeLessThan(400);
  await page.waitForTimeout(800);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-mobile.png` });

  // Typed commands are logged (the agent arrives in Week 2).
  await page.keyboard.press("/");
  await page.keyboard.type("Make the logo bigger");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "Command log" })).toContainText("Make the logo bigger");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-log.png` });

  expect(errors, "no console errors (e.g. hydration mismatches)").toEqual([]);
});
