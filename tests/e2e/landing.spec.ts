import { expect, test } from "@playwright/test";

test("landing page: hero, demo, sections, footer, and Try it free opens the editor", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Speak. Your website appears.");
  await expect(page.getByRole("heading", { name: "From a sentence to a site in seconds" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Everything you need, nothing to learn" })).toBeVisible();
  await expect(page.locator("details")).toHaveCount(5);
  await expect(page.getByRole("link", { name: "Talha Rizwan" })).toHaveAttribute("href", "https://talharizwan.dev/");

  // The demo loads after idle and starts "speaking" the first command.
  const demo = page.getByRole("img", { name: /Demo: saying/ });
  await expect(demo).toBeVisible({ timeout: 10_000 });
  await expect(demo).toContainText("Make a website for a bakery", { timeout: 10_000 });

  // Metadata: OG image + icon.
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /\/icon[^/]*\.svg/); // in a route group Next serves it with a hash: /icon-xxxx.svg

  await page.getByRole("link", { name: "Try it free" }).click();
  // In `next dev` the first visit compiles /editor (and the proxy refreshes the Supabase session): allow time.
  await expect(page).toHaveURL(/\/editor$/, { timeout: 20_000 });
  expect(errors).toEqual([]);
});
