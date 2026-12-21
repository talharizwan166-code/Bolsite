import { expect, test } from "@playwright/test";

/**
 * Sign-in UI. Works with or without Supabase configured: without it the app is local-only and /login says so.
 * The magic-link request is mocked, so no email is ever sent and no user is created.
 */
test("the login page sends a magic link (mocked) or explains that sign-in is not set up", async ({ page }) => {
  let otpCalls = 0;
  await page.route("**/auth/v1/otp**", (route) => {
    otpCalls++;
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto("/login");
  await page.locator("main[data-ready]").waitFor();
  await expect(page.getByRole("heading", { name: "Sign in to BolSite" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue without an account" })).toHaveAttribute("href", "/editor");

  if (await page.getByTestId("auth-not-configured").isVisible()) {
    await expect(page.getByLabel("Email")).toHaveCount(0);
    return;
  }

  // A bad address is rejected in the page, without calling Supabase.
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  // Scoped to main: Next's route announcer is also role="alert".
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter a valid email address.");
  expect(otpCalls).toBe(0);

  await page.getByLabel("Email").fill("bolsite-e2e@example.com");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByText("bolsite-e2e@example.com")).toBeVisible();
  expect(otpCalls).toBe(1);
});

test("a bad or missing callback code returns to /login with an error, never a crash", async ({ page }) => {
  await page.goto("/auth/callback?code=not-a-real-code&next=//evil.example");
  await expect(page).toHaveURL(/\/login\?error=/);
  expect(new URL(page.url()).searchParams.get("next")).toBeNull();
});

test("logged out, the editor still works locally; the sign-in banner appears only when sign-in is available", async ({ page }) => {
  await page.goto("/login");
  await page.locator("main[data-ready]").waitFor();
  const configured = !(await page.getByTestId("auth-not-configured").isVisible());

  await page.goto("/editor");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", /saved|unsaved|saving/);
  if (configured) {
    await expect(page.getByTestId("signin-banner")).toContainText("Sign in to save your sites online and publish them");
    await expect(page.getByTestId("sign-in-link")).toHaveAttribute("href", "/login");
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByTestId("signin-banner")).toHaveCount(0);
  } else {
    await expect(page.getByTestId("signin-banner")).toHaveCount(0);
    await expect(page.getByTestId("sign-in-link")).toHaveCount(0);
  }
});
