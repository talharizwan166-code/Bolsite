import { expect, test, type Page } from "@playwright/test";

async function open(page: Page) {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => "__bolsite" in window);
}
const preview = (page: Page) => page.getByRole("main", { name: "Site preview" });

test("Sections tab: hide with the eye, reorder with the keyboard, both undoable", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Sections" }).click();
  const list = page.getByRole("list", { name: "Sections" });
  await expect(list.locator("li")).toHaveCount(6);

  await list.getByRole("button", { name: "Hide Testimonials" }).click();
  await expect(preview(page).locator('[data-section-id="sec_testi01"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(preview(page).locator('[data-section-id="sec_testi01"]')).toHaveCount(1);

  // Keyboard drag: focus the footer's handle, pick up, move up twice, drop.
  await list.getByRole("button", { name: "Drag to reorder Footer" }).focus();
  // dnd-kit measures between moves, so give each key a moment (a person never presses this fast).
  for (const key of ["Space", "ArrowUp", "ArrowUp", "Space"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(250);
  }
  await expect
    .poll(() => preview(page).locator("[data-section-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-section-type"))))
    .toEqual(["navbar", "hero", "menu", "footer", "testimonials", "contact"]);
});

test("Theme tab: a palette and a font apply through set_theme", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Theme" }).click();
  await page.getByRole("button", { name: "Ocean" }).click();
  await expect.poll(() => page.evaluate(() => (window as never as { __bolsite: { getState: () => { site: { theme: { primary: string } } } } }).__bolsite.getState().site.theme.primary)).toBe("#2563EB");
  await page.getByRole("radio", { name: /Playfair Display/ }).click();
  await expect(page.getByRole("radio", { name: /Playfair Display/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("tab", { name: /Voice/ }).click();
  await page.getByRole("tab", { name: /History/ }).click();
  await expect(page.getByRole("list", { name: "History timeline" })).toContainText("Theme: Ocean palette");
});

test("project name is editable and the rename is undoable", async ({ page }) => {
  await open(page);
  const name = page.getByRole("textbox", { name: "Project name" });
  await name.click();
  await name.fill("Crumbs & Co");
  await name.press("Enter");
  await expect(page.getByText("crumbs-and-co.bolsite.app")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(name).toHaveValue("Sugar & Crumb Bakery");
});

test("new site shows the empty state; an example chip sends its prompt", async ({ page }) => {
  let sent = "";
  await page.route("**/api/agent", async (route) => {
    sent = (route.request().postDataJSON() as { command: string }).command;
    await route.fulfill({
      json: {
        operations: [
          {
            op: "create_site",
            args: {
              name: "Iron Gym",
              theme: { primary: "#F97316", secondary: "#1F2937", background: "#0B0B0F", text: "#F9FAFB", font: "poppins", radius: "md" },
              sections: [{ type: "hero", props: { heading: "Train hard", subheading: "Open 24/7", headingSize: "xl" } }],
            },
          },
        ],
        message: 'Created "Iron Gym" with 1 sections',
      },
    });
  });
  await open(page);
  await page.getByRole("button", { name: "New site" }).click();
  await expect(page.getByTestId("empty-canvas")).toContainText("Describe your website…");
  await expect(page.getByRole("group", { name: "Example websites" }).getByRole("button")).toHaveCount(6);
  await page.getByRole("button", { name: "Gym" }).click();
  await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Train hard");
  expect(sent).toMatch(/gym/i);
});

test("? opens the shortcuts dialog; the theme toggle switches to light mode", async ({ page }) => {
  await open(page);
  await page.locator("body").click({ position: { x: 700, y: 30 } });
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Toggle light or dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
});

test("agent errors show a friendly toast", async ({ page }) => {
  await page.route("**/api/agent", (route) => route.fulfill({ status: 422, json: { error: "The AI's edits were invalid, so nothing was changed. Try rephrasing." } }));
  await open(page);
  await page.getByRole("textbox", { name: "Command" }).fill("do something odd");
  await page.getByRole("textbox", { name: "Command" }).press("Enter");
  await expect(page.locator("[data-sonner-toast]")).toContainText("nothing was changed");
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("full-screen preview with one floating mic and a panel sheet", async ({ page }) => {
    await page.addInitScript(() => {
      class FakeRecognition {
        lang = "";
        continuous = false;
        interimResults = false;
        maxAlternatives = 1;
        onresult: unknown = null;
        onerror: unknown = null;
        onend: (() => void) | null = null;
        start() {}
        stop() {
          setTimeout(() => this.onend?.(), 10);
        }
        abort() {}
      }
      Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true });
      Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true });
    });
    await open(page);
    await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(1);
    await expect(page.getByTestId("voice-panel")).toHaveCount(1);
    const box = (await preview(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(380);
    await page.getByRole("button", { name: "Open the editor panel" }).click();
    const sheet = page.getByRole("dialog", { name: "Editor panel" });
    await expect(sheet.getByRole("tab", { name: "Sections" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(1);
    await sheet.getByRole("button", { name: "Close the editor panel" }).click();
    await expect(sheet).toHaveCount(0);
  });
});
