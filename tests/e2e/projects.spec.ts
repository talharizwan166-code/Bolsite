import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

async function openEditor(page: Page, path = "/editor") {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => "__bolsite" in window);
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
}
const h1 = (page: Page) => page.getByRole("main", { name: "Site preview" }).getByRole("heading", { level: 1 });

test("edits auto-save after 1 s and survive a reload", async ({ page }) => {
  await openEditor(page);
  await expect(page).toHaveURL(/project=prj_/);
  await page.evaluate(() => {
    type Store = { getState: () => { applyOperations: (ops: unknown[], label?: string) => unknown } };
    (window as unknown as { __bolsite: Store }).__bolsite
      .getState()
      .applyOperations([{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: "Saved heading" } } }], "x");
  });
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "unsaved");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 4000 });
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(h1(page)).toHaveText("Saved heading");
});

const setHeading = (page: Page, heading: string) =>
  page.evaluate((text) => {
    type Store = { getState: () => { applyOperations: (ops: unknown[], label?: string) => unknown } };
    (window as unknown as { __bolsite: Store }).__bolsite
      .getState()
      .applyOperations([{ op: "update_section_props", args: { sectionId: "sec_hero01", props: { heading: text } } }], "x");
  }, heading);

test("logged out, projects stay in this browser (local mode), with no cloud calls", async ({ page }) => {
  const cloudCalls: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/projects|\/rest\/v1\/projects/.test(r.url())) cloudCalls.push(r.url());
  });
  await openEditor(page);
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-store", "local");
  await setHeading(page, "Local only");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 4000 });
  await page.goto("/projects");
  await expect(page.getByRole("list", { name: "My projects" }).locator(":scope > li")).toHaveCount(1);
  expect(cloudCalls).toEqual([]);
});

test("a save from another tab shows the conflict dialog: Keep mine overwrites, Reload takes theirs", async ({ context }) => {
  const a = await context.newPage();
  await openEditor(a);
  const url = a.url();
  const b = await context.newPage();
  await openEditor(b, url.replace(/^https?:\/\/[^/]+/, ""));

  // Tab A saves first; tab B still has the old version.
  await setHeading(a, "From tab A");
  await expect(a.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 4000 });
  await setHeading(b, "From tab B");
  const dialog = b.getByTestId("conflict-dialog");
  await expect(dialog).toBeVisible({ timeout: 4000 });
  await expect(dialog).toContainText("This project was changed in another tab");
  await expect(b.getByTestId("save-status")).toHaveAttribute("data-status", "conflict");

  await dialog.getByRole("button", { name: "Keep mine" }).click();
  await expect(dialog).toBeHidden();
  await expect(b.getByTestId("save-status")).toHaveAttribute("data-status", "saved");

  // Now tab A is behind: its next edit conflicts; Reload shows tab B's version.
  await setHeading(a, "A again");
  const dialogA = a.getByTestId("conflict-dialog");
  await expect(dialogA).toBeVisible({ timeout: 4000 });
  await dialogA.getByRole("button", { name: "Reload" }).click();
  await expect(dialogA).toBeHidden();
  await expect(h1(a)).toHaveText("From tab B");
});

test("My projects: cards with mini previews, open, duplicate, delete with confirm, export and import .json", async ({ page }) => {
  await openEditor(page);
  // A second, new project.
  await page.getByRole("button", { name: "New site" }).click();
  await expect(page.getByTestId("empty-canvas")).toBeVisible();
  await page.getByRole("textbox", { name: "Project name" }).fill("Second site");
  await page.getByRole("textbox", { name: "Project name" }).press("Enter");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 4000 });

  await page.getByRole("link", { name: "My projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  const list = page.getByRole("list", { name: "My projects" });
  await expect(list.locator(":scope > li")).toHaveCount(2);
  await expect(list.locator(":scope > li").first()).toContainText("Second site"); // most recent first
  await expect(list.locator(":scope > li").nth(1).locator(".site-root h1")).toHaveText("Baked fresh every morning, with love"); // live mini preview

  await list.getByRole("button", { name: "Duplicate Sugar & Crumb Bakery" }).click();
  await expect(list.locator(":scope > li")).toHaveCount(3);

  // Export a backup, delete, then import it back.
  const download = page.waitForEvent("download");
  await list.getByRole("button", { name: "Download .json backup Second site" }).click();
  const file = await (await download).path();
  expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({ format: "bolsite-project", version: 1, project: { name: "Second site" } });

  await list.getByRole("button", { name: "Delete Second site" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(list.locator(":scope > li")).toHaveCount(2);
  await expect(list).not.toContainText("Second site");

  await page.getByLabel("Import .json").setInputFiles(file);
  await expect(list.locator(":scope > li")).toHaveCount(3);
  await expect(list).toContainText("Second site");

  // Open goes back to the editor with that project.
  await list.getByRole("button", { name: "Open Sugar & Crumb Bakery (copy)" }).first().click();
  await expect(page).toHaveURL(/\/editor\?project=prj_/);
  await expect(page.getByRole("textbox", { name: "Project name" })).toHaveValue("Sugar & Crumb Bakery (copy)");
});
