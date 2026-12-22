import { expect, test } from "@playwright/test";

/** Stats without an account (the signed-in Stats tab is covered by the live script with a temporary account). */

test("logged out, the Stats tab explains that stats need sign-in and publishing; no stats are fetched", async ({ page }) => {
  const statsRequests: string[] = [];
  page.on("request", (r) => {
    if (/page_views|\/view$/.test(r.url())) statsRequests.push(r.url());
  });
  await page.goto("/editor");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.getByRole("tab", { name: "Stats" }).click();
  await expect(page.getByTestId("stats-note")).toHaveText("Sign in and publish your site to see how many people visit it.");
  expect(statsRequests).toEqual([]); // the editor preview never sends view beacons
});

test("the view beacon endpoint answers 204 and never reveals anything", async ({ request }) => {
  const res = await request.post("/api/public/sites/no-such-site-e2e/view", { data: JSON.stringify({ r: "https://google.com" }), headers: { "content-type": "text/plain" } });
  expect(res.status()).toBe(204);
  expect(await res.text()).toBe("");
});
