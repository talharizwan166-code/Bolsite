import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SCREENSHOT_DIR;

const URDU_SITE = {
  name: "میٹھی بیکری",
  theme: { primary: "#DB2777", secondary: "#FBCFE8", background: "#FFF7FA", text: "#3B0A24", font: "poppins", radius: "lg" },
  sections: [
    { type: "navbar", props: { logoText: "میٹھی بیکری", logoSize: "md", links: [{ label: "مینو", href: "#menu" }, { label: "رابطہ", href: "#contact" }] } },
    {
      type: "hero",
      props: { heading: "ہر صبح تازہ، محبت کے ساتھ", subheading: "لاہور میں 2014 سے کیک، کروسان اور خاص مواقع کی مٹھائیاں۔", buttonText: "کیک آرڈر کریں", headingSize: "xl" },
    },
    {
      type: "menu",
      props: {
        title: "آج کا مینو",
        items: [
          { name: "اسٹرابیری کریم کیک", description: "ونیلا اسپنج، تازہ اسٹرابیری۔", price: "Rs 2,400" },
          { name: "مکھن والا کروسان", description: "فرانسیسی مکھن۔", price: "Rs 350" },
        ],
      },
    },
    { type: "contact", props: { title: "ہم سے ملیں", phone: "+92 300 1234567", showForm: true } },
  ],
};

async function applyOps(page: Page, ops: unknown[], label: string) {
  await page.evaluate(
    ([ops, label]) => {
      type Store = { getState: () => { applyOperations: (ops: unknown[], label?: string) => { ok: boolean } } };
      return (window as unknown as { __bolsite: Store }).__bolsite.getState().applyOperations(ops as unknown[], label as string);
    },
    [ops, label] as const,
  );
}

test("Urdu site: right-to-left, Urdu fonts, mirrored alignment, Urdu labels; switching back restores LTR", async ({ page }) => {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => "__bolsite" in window);

  // The site language is a project setting in the Theme tab (an undoable operation).
  await page.getByRole("tab", { name: "Theme" }).click();
  await page.getByRole("radio", { name: /Urdu/ }).click();
  await applyOps(page, [{ op: "create_site", args: URDU_SITE }], "ek bakery ki website banao");

  const root = page.locator(".site-root");
  await expect(root).toHaveAttribute("dir", "rtl");
  await expect(root).toHaveAttribute("lang", "ur");
  const h1 = root.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1); // the old hero finishes its exit animation first
  await expect(h1).toHaveText("ہر صبح تازہ، محبت کے ساتھ");
  expect(await h1.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Nastaliq/i);
  expect(await root.locator("p").first().evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Naskh/i);

  // Mirrored: the logo sits on the right, the hero text block starts on the right.
  const nav = root.locator('[data-section-type="navbar"]');
  const logo = (await nav.locator("a").first().boundingBox())!;
  const navBox = (await nav.boundingBox())!;
  expect(logo.x + logo.width / 2).toBeGreaterThan(navBox.x + navBox.width / 2);
  expect(await h1.evaluate((el) => getComputedStyle(el).textAlign)).toBe("start");

  // Fixed labels come in Urdu.
  await expect(root.getByRole("button", { name: "پیغام بھیجیں" })).toBeVisible();
  await expect(root.getByText("رابطہ").first()).toBeVisible();
  await page.waitForTimeout(1200);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/urdu-site.png` });

  await page.getByRole("radio", { name: "English" }).click();
  await expect(root).toHaveAttribute("dir", "ltr");
});

test("the editor UI switches to Urdu (RTL, translated labels) and back", async ({ page }) => {
  await page.goto("/editor");
  await page.waitForLoadState("networkidle");
  // Wait until a project is open: before that a click can be lost (page not interactive yet, top bar still shifting).
  await expect(page.getByTestId("editor-body")).toHaveAttribute("aria-busy", "false");
  await page.getByRole("button", { name: "Switch the editor to Urdu" }).click();
  const shell = page.locator('div[dir="rtl"][lang="ur"]').first();
  await expect(shell).toBeVisible();
  await expect(page.getByRole("tab", { name: "آواز" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "حصے" })).toBeVisible();
  await expect(page.getByRole("button", { name: "بولنے کے لیے دبائے رکھیں" })).toBeVisible();
  // The panel is now on the right; the site preview keeps its own (English, LTR) direction.
  const panel = (await page.getByRole("complementary", { name: "Editor panel" }).boundingBox())!;
  expect(panel.x).toBeGreaterThan(700);
  await expect(page.locator(".site-root")).toHaveAttribute("dir", "ltr");
  if (SHOTS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/urdu-ui.png` });
  }
  // The choice persists across reloads.
  await page.reload();
  await expect(page.getByRole("tab", { name: "آواز" })).toBeVisible();
  await page.getByRole("button", { name: "ایڈیٹر انگریزی میں کریں" }).click();
  await expect(page.getByRole("tab", { name: "Voice" })).toBeVisible();
});
