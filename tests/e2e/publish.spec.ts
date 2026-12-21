import { expect, test } from "@playwright/test";

/** Publish without a real account: the 404 for unknown/unpublished addresses and the logged-out prompt. */

test("an unknown or unpublished address is a 404 page, not an error", async ({ page }) => {
  for (const slug of ["no-such-site-e2e", "admin", "Not_A_Slug"]) {
    const res = await page.goto(`/s/${slug}`);
    expect(res?.status(), slug).toBe(404);
    await expect(page.getByRole("heading", { name: "This site is not available" })).toBeVisible();
  }
});

test("logged out, Publish explains that it needs an account (or is disabled without sign-in)", async ({ page }) => {
  await page.goto("/editor");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  const button = page.getByRole("button", { name: "Publish" });
  if (await button.isDisabled()) return; // local-only server: no Supabase configured
  await button.click();
  const dialog = page.getByTestId("publish-dialog");
  await expect(dialog.getByRole("heading", { name: "Sign in to publish" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  await expect(page.getByTestId("live-badge")).toHaveCount(0);
});
