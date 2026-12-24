import { expect, test } from "@playwright/test";

const SHOTS = process.env.SCREENSHOT_DIR;

test("editor renders the sample bakery site and toggles mobile width", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/editor");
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

test("clarification options are clickable chips; focus and history go with the next command", async ({ page }) => {
  const bodies: { command: string; lastEditedSectionId: string | null; history: { command: string; result: string }[] }[] = [];
  await page.route("**/api/agent", async (route) => {
    const body = route.request().postDataJSON();
    bodies.push(body);
    if (body.command === "make the logo bigger") {
      return route.fulfill({
        json: { operations: [{ op: "update_section_props", args: { sectionId: "sec_nav01", props: { logoSize: "lg" } } }], message: "Updated navbar logo size" },
      });
    }
    if (body.command === "change the colour") {
      return route.fulfill({
        json: { operations: [], message: "Which colour?", clarification: { question: "Which colour should change?", options: ["Buttons", "Background"] } },
      });
    }
    return route.fulfill({ json: { operations: [{ op: "set_theme", args: { background: "#FCE7F3" } }], message: "Changed theme background" } });
  });
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("textbox", { name: "Command" });

  await box.fill("make the logo bigger");
  await box.press("Enter");
  await expect(page.getByRole("list", { name: "Command log" })).toContainText("Updated navbar logo size");

  await box.fill("change the colour");
  await box.press("Enter");
  const chips = page.getByRole("group", { name: "Answer options" });
  await expect(chips).toBeVisible();
  await expect(page.getByText("Which colour should change?")).toBeVisible();
  await chips.getByRole("button", { name: "Background" }).click();
  await expect(page.getByRole("list", { name: "Command log" })).toContainText("Changed theme background");

  expect(bodies.map((b) => b.command)).toEqual(["make the logo bigger", "change the colour", "Background"]);
  expect(bodies[1].lastEditedSectionId).toBe("sec_nav01");
  expect(bodies[2].history.map((h) => h.command)).toEqual(["make the logo bigger", "change the colour"]);
  expect(bodies[2].history[1].result).toContain("Which colour should change?");
});

test("type a command → the preview changes → undo → it is back as it was", async ({ page }) => {
  await page.route("**/api/agent", (route) =>
    route.fulfill({
      json: {
        operations: [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Fresh Bakes" } } }],
        message: "Updated hero heading",
      },
    }),
  );
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  const h1 = page.getByRole("main", { name: "Site preview" }).getByRole("heading", { level: 1 });
  await expect(h1).toHaveText("Baked fresh every morning, with love");

  const box = page.getByRole("textbox", { name: "Command" });
  await box.fill("change the heading to Fresh Bakes");
  await box.press("Enter");
  await expect(h1).toHaveText("Fresh Bakes");

  const undo = page.getByRole("button", { name: "Undo" });
  await undo.click();
  await expect(h1).toHaveText("Baked fresh every morning, with love");
  await expect(undo).toBeDisabled();
});
