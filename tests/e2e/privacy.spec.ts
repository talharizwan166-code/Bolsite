import { expect, test } from "@playwright/test";

test("the privacy page explains what is stored and is linked from the landing page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  for (const heading of ["If you use the editor without an account", "If you sign in", "Visitors of a published website", "Who processes the data", "How long it is kept"]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await expect(page.getByText(/No cookies are set/)).toBeVisible();
});

test("security headers are sent", async ({ request }) => {
  const res = await request.get("/privacy");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});
