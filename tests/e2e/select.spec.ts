import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SCREENSHOT_DIR;

async function open(page: Page) {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => "__bolsite" in window);
  await page.waitForTimeout(700);
}
const preview = (page: Page) => page.getByRole("main", { name: "Site preview" });
const order = (page: Page) =>
  preview(page).locator("[data-section-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-section-type")));

test("hover labels a section; click selects it and shows the toolbar; toolbar actions are undoable", async ({ page }) => {
  await open(page);
  const menu = preview(page).locator('[data-section-type="menu"]');
  // Below the sticky navbar, which can cover the top of a section after scrolling.
  await menu.hover({ position: { x: 20, y: 150 } });
  await expect.poll(() => menu.evaluate((el) => getComputedStyle(el, "::after").content)).toBe('"menu"');

  await menu.click({ position: { x: 20, y: 150 } });
  await expect(menu).toHaveAttribute("data-selected", "");
  const toolbar = page.getByRole("toolbar", { name: /Menu section actions/ });
  await expect(toolbar).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/select-section.png` });

  await toolbar.getByRole("button", { name: "Move down" }).click();
  await expect.poll(() => order(page)).toEqual(["navbar", "hero", "testimonials", "menu", "contact", "footer"]);
  await toolbar.getByRole("button", { name: "Duplicate" }).click();
  await expect(preview(page).locator('[data-section-type="menu"]')).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => order(page)).toEqual(["navbar", "hero", "menu", "testimonials", "contact", "footer"]);

  await page.keyboard.press("Escape");
  await expect(menu).not.toHaveAttribute("data-selected", "");
  await expect(toolbar).toHaveCount(0);
});

test("clicking a text selects that field and the agent receives it", async ({ page }) => {
  let body: { command: string; selection?: { sectionId: string; field?: string } } | null = null;
  await page.route("**/api/agent", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({
      json: { operations: [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Opening Soon" } } }], message: "Updated hero heading" },
    });
  });
  await open(page);
  const h1 = preview(page).getByRole("heading", { level: 1 });
  await h1.click();
  await expect(h1.locator("[data-field='heading']")).toHaveAttribute("data-selected", "");
  await expect(page.getByTestId("selection-hint")).toContainText("hero › heading");

  await page.getByRole("textbox", { name: "Command" }).fill("change this to Opening Soon");
  await page.getByRole("textbox", { name: "Command" }).press("Enter");
  await expect(h1).toHaveText("Opening Soon");
  expect(body!.selection).toEqual({ sectionId: "sec_hero01", field: "heading" });
});

test("double-click edits text in place; Enter saves as one undo step, Escape cancels", async ({ page }) => {
  await open(page);
  const h1 = preview(page).getByRole("heading", { level: 1 });
  await h1.dblclick();
  const editor = preview(page).getByRole("textbox", { name: "Edit text" });
  await expect(editor).toBeFocused();
  await page.keyboard.type("Fresh Bakes");
  await page.keyboard.press("Enter");
  await expect(h1).toHaveText("Fresh Bakes");
  await expect(page.getByRole("list", { name: "Command log" })).toContainText("Edited hero heading");

  // A list item (menu price) goes through update_list_item.
  const price = preview(page).locator('[data-field="items.0.price"]');
  await price.dblclick();
  await page.keyboard.type("Rs 2,600");
  await page.keyboard.press("Enter");
  await expect(price).toHaveText("Rs 2,600");

  // Escape cancels without a change.
  await h1.dblclick();
  await page.keyboard.type("Nope");
  await page.keyboard.press("Escape");
  await expect(h1).toHaveText("Fresh Bakes");

  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(h1).toHaveText("Baked fresh every morning, with love");
});

test("Speak to edit starts the mic and the spoken command goes with the selection", async ({ page }) => {
  await page.addInitScript(() => {
    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onerror: unknown = null;
      onend: (() => void) | null = null;
      onstart: (() => void) | null = null;
      onaudiostart: (() => void) | null = null;
      start() {
        setTimeout(() => this.onaudiostart?.(), 10);
      }
      stop() {
        setTimeout(() => {
          this.onresult?.({ results: [Object.assign([{ transcript: "isko bara karo" }], { isFinal: true })] });
          this.onend?.();
        }, 20);
      }
      abort() {
        this.onend?.();
      }
    }
    Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true });
    Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true });
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  });
  let body: { command: string; selection?: { sectionId: string } } | null = null;
  await page.route("**/api/agent", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { operations: [{ op: "update_section_props", args: { sectionId: "sec_nav01", props: { logoSize: "lg" } } }], message: "ok" } });
  });
  await open(page);
  await preview(page).locator('[data-section-type="navbar"]').click({ position: { x: 600, y: 10 } });
  const toolbar = page.getByRole("toolbar", { name: /Navbar section actions/ });
  await toolbar.getByRole("button", { name: "Speak to edit" }).click();
  await expect(toolbar.getByRole("button", { name: "Stop and send" })).toBeVisible();
  await toolbar.getByRole("button", { name: "Stop and send" }).click();
  await expect.poll(() => body?.command).toBe("isko bara karo");
  expect(body!.selection).toEqual({ sectionId: "sec_nav01" });
});
