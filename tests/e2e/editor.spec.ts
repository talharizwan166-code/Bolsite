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

  // Typed commands go to /api/agent (mocked here so the test never calls Groq) and the edit is applied.
  await page.route("**/api/agent", (route) =>
    route.fulfill({
      json: {
        operations: [{ op: "update_section_props", args: { sectionId: "sec_nav01", props: { logoSize: "xl" } } }],
        message: "Updated navbar logo size",
        meta: { ms: 420, rounds: 1 },
      },
    }),
  );
  await page.keyboard.press("/");
  await page.keyboard.type("Make the logo bigger");
  await page.keyboard.press("Enter");
  const log = page.getByRole("list", { name: "Command log" });
  await expect(log).toContainText("Make the logo bigger");
  await expect(log).toContainText("Updated navbar logo size");
  await expect(page.getByRole("button", { name: /undo/i }).first()).toBeEnabled();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-log.png` });

  expect(errors, "no console errors (e.g. hydration mismatches)").toEqual([]);
});

test("undo/redo via buttons and Ctrl+Z / Ctrl+Shift+Z", async ({ page }) => {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  const preview = page.getByRole("main", { name: "Site preview" });
  const h1 = preview.getByRole("heading", { level: 1 });
  const undo = page.getByRole("button", { name: "Undo" });
  const redo = page.getByRole("button", { name: "Redo" });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  // The agent isn't wired yet, so drive the store through the dev-only console hook.
  await page.waitForFunction(() => "__bolsite" in window);
  await page.evaluate(() => {
    type Store = { getState: () => { applyOperations: (ops: unknown[], label?: string) => unknown } };
    (window as unknown as { __bolsite: Store }).__bolsite.getState().applyOperations(
      [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Fresh Bakes" } } }],
      "Change the heading to Fresh Bakes",
    );
  });
  await expect(h1).toHaveText("Fresh Bakes");
  await expect(page.getByRole("list", { name: "Command log" })).toContainText("Applied");

  await undo.click();
  await expect(h1).toHaveText("Baked fresh every morning, with love");
  await redo.click();
  await expect(h1).toHaveText("Fresh Bakes");

  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+z");
  await expect(h1).toHaveText("Baked fresh every morning, with love");
  await expect(undo).toBeDisabled();
  await page.keyboard.press("Control+Shift+z");
  await expect(h1).toHaveText("Fresh Bakes");
  await expect(redo).toBeDisabled();
});
