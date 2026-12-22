import { expect, test } from "@playwright/test";

/** Inbox without a real account (signed-in flows are covered by the live script with temporary accounts). */

test("logged out, /inbox asks to sign in (or explains that sign-in is not set up)", async ({ page }) => {
  await page.goto("/inbox");
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  const signedOut = page.getByTestId("inbox-signed-out");
  const localOnly = page.getByTestId("inbox-local-only");
  await expect(signedOut.or(localOnly)).toBeVisible();
  if (await signedOut.isVisible()) {
    await expect(signedOut.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=/inbox");
  }
  // No inbox data or settings for logged-out visitors.
  await expect(page.getByTestId("inbox-list")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Email settings" })).toHaveCount(0);
});

test("logged out, the editor top bar has no Inbox button", async ({ page }) => {
  await page.goto("/editor");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await expect(page.getByTestId("inbox-button")).toHaveCount(0);
});
