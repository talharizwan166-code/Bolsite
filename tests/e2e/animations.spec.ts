import { expect, test, type Page } from "@playwright/test";

/** Drive the store through the dev-only window.__bolsite hook (no agent / Groq needed). */
async function apply(page: Page, ops: unknown[], label: string) {
  await page.evaluate(
    ([ops, label]) => {
      type Store = { getState: () => { applyOperations: (ops: unknown[], label?: string) => unknown } };
      (window as unknown as { __bolsite: Store }).__bolsite.getState().applyOperations(ops as unknown[], label as string);
    },
    [ops, label] as const,
  );
}

async function open(page: Page) {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => "__bolsite" in window);
  await page.waitForTimeout(800); // initial fade-in
}

const preview = (page: Page) => page.getByRole("main", { name: "Site preview" });

test("an added section slides in and the preview scrolls to it", async ({ page }) => {
  await open(page);
  const scroller = page.getByTestId("preview-scroll");
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0);
  await apply(page, [{ op: "add_section", args: { type: "about", props: { title: "Our story", text: "Family bakers since 2014." } } }], "add an about section");
  const about = preview(page).locator('[data-section-type="about"]');
  await expect(about).toBeVisible();
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
  await expect(about).toBeInViewport();
});

test("edited props flash the section and the new text types in", async ({ page }) => {
  await open(page);
  const hero = preview(page).locator('[data-section-id="sec_hero01"]');
  // Record whether the typing caret ever appears (the animation is short, so don't race it under load).
  await page.evaluate(() => {
    const w = window as unknown as { __sawCaret: boolean };
    w.__sawCaret = false;
    new MutationObserver(() => {
      if (document.querySelector('[data-section-id="sec_hero01"] .typed-caret')) w.__sawCaret = true;
    }).observe(document.body, { subtree: true, childList: true });
  });
  await apply(page, [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Fresh Bakes daily" } } }], "heading");
  await expect(hero.locator("[data-change-flash]")).toHaveAttribute("data-flashed", /\d+/);
  // Untouched sections do not flash.
  await expect(preview(page).locator('[data-section-id="sec_menu01"] [data-change-flash]')).not.toHaveAttribute("data-flashed", /./);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sawCaret: boolean }).__sawCaret)).toBe(true);
  await expect(hero.getByRole("heading", { level: 1 })).toHaveText("Fresh Bakes daily");
  await expect(hero.locator(".typed-caret")).toHaveCount(0);
});

test("a removed section collapses its height before it disappears", async ({ page }) => {
  await open(page);
  const testi = preview(page).locator('[data-section-id="sec_testi01"]');
  const before = (await testi.boundingBox())!.height;
  await apply(page, [{ op: "remove_section", args: { sectionId: "sec_testi01" } }], "remove testimonials");
  await page.waitForTimeout(120);
  const mid = await testi.boundingBox();
  if (mid) expect(mid.height).toBeLessThan(before);
  await expect(testi).toHaveCount(0);
  await expect(preview(page).locator("[data-section-id]")).toHaveCount(5);
});

test("theme colours are registered so they cross-fade", async ({ page }) => {
  await open(page);
  const root = preview(page).locator(".site-root");
  expect(await root.evaluate((el) => getComputedStyle(el).transitionProperty)).toContain("--site-bg");
  await apply(page, [{ op: "set_theme", args: { background: "#111111" } }], "dark");
  await expect.poll(() => root.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(17, 17, 17)");
});

test("history timeline lists each step with 'undo to here'", async ({ page }) => {
  await open(page);
  const h1 = preview(page).getByRole("heading", { level: 1 });
  await apply(page, [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "One" } } }], "heading one");
  await apply(page, [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Two" } } }], "heading two");
  await apply(page, [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Three" } } }], "heading three");

  await page.getByRole("tab", { name: /History/ }).click();
  const timeline = page.getByRole("list", { name: "History timeline" });
  await expect(timeline.locator("li[data-state]")).toHaveCount(3);
  await expect(timeline.locator('li[data-state="current"]')).toContainText("heading three");

  await timeline.getByRole("button", { name: "Undo to here: heading one" }).click();
  await expect(h1).toHaveText("One");
  await expect(timeline.locator('li[data-state="undone"]')).toHaveCount(2);
  await timeline.getByRole("button", { name: "Redo" }).click();
  await expect(h1).toHaveText("Two");
  await timeline.getByRole("button", { name: "Undo all" }).click();
  await expect(h1).toHaveText("Baked fresh every morning, with love");
});

test("reduced motion: text changes instantly, no typewriter", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await apply(page, [{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Instant" } } }], "heading");
  const hero = preview(page).locator('[data-section-id="sec_hero01"]');
  await expect(hero.getByRole("heading", { level: 1 })).toHaveText("Instant", { timeout: 200 });
  await expect(hero.locator(".typed-caret")).toHaveCount(0);
});
