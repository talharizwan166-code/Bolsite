import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * WhatsApp, ordering and booking in the editor preview and in the exported file (no backend needed).
 * The published-page flows (real orders and bookings) are covered by the live script with temporary accounts.
 */

type Store = { getState(): { applyOperations(ops: unknown[], label: string): void; site: { sections: { id: string; type: string }[] } } };

const hours = { open: "10:00", close: "20:00" };
const everyDay = { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours };

async function addBusinessSections(page: Page, display: "floating" | "banner" = "floating") {
  await page.goto("/editor");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.waitForFunction(() => "__bolsite" in window);
  await page.evaluate(
    ({ display, everyDay }) => {
      const store = (window as unknown as { __bolsite: Store }).__bolsite;
      const menu = store.getState().site.sections.find((s) => s.type === "menu")!;
      store.getState().applyOperations(
        [
          { op: "add_section", args: { type: "whatsapp", props: { phone: "+923001234567", message: "Salam! I have a question.", label: "Chat with us", display } } },
          { op: "add_section", args: { type: "booking", props: { title: "Book a table", services: [{ name: "Table for 2", durationMin: 60 }], openingHours: everyDay, slotMinutes: 30 } } },
          { op: "update_list_item", args: { sectionId: menu.id, listKey: "items", index: 0, value: { orderable: true } } },
        ],
        "business sections",
      );
    },
    { display, everyDay },
  );
}

test("editor preview: floating WhatsApp button, booking form with slots, Add buttons on orderable items", async ({ page }) => {
  await addBusinessSections(page);
  const preview = page.locator(".site-root");
  const wa = preview.getByTestId("whatsapp-floating");
  await expect(wa).toBeVisible();
  await expect(wa).toHaveAttribute("href", "https://wa.me/923001234567?text=Salam!%20I%20have%20a%20question.");
  // Bottom-right on an English site.
  const box = (await wa.boundingBox())!;
  const frame = (await preview.boundingBox())!;
  expect(box.x).toBeGreaterThan(frame.x + frame.width / 2);

  const booking = preview.getByTestId("booking-form");
  await booking.scrollIntoViewIfNeeded();
  await expect(booking.getByRole("combobox").first()).toHaveValue("0");
  await expect(booking.getByTestId("booking-slots").getByRole("radio").first()).toBeVisible();
  // The editor preview never sends: the button stays disabled until a time is picked, and nothing is posted.
  await expect(booking.getByRole("button", { name: "Book now" })).toBeDisabled();

  await expect(preview.getByTestId("order-add")).toHaveCount(1);
  await preview.getByTestId("order-add").click();
  await expect(page.getByTestId("order-bar")).toHaveCount(0); // no cart in the editor
});

test("Urdu site: the floating button sits bottom-left", async ({ page }) => {
  await addBusinessSections(page);
  await page.evaluate(() => (window as unknown as { __bolsite: Store }).__bolsite.getState().applyOperations([{ op: "set_site_language", args: { language: "ur" } }], "urdu"));
  const preview = page.locator(".site-root");
  const box = (await preview.getByTestId("whatsapp-floating").boundingBox())!;
  const frame = (await preview.boundingBox())!;
  expect(box.x).toBeLessThan(frame.x + frame.width / 2);
});

test("export: WhatsApp works without JavaScript; ordering and booking (they need the server) are left out for an unpublished site", async ({ page }) => {
  await addBusinessSections(page, "banner");
  await page.locator("body").click({ position: { x: 700, y: 30 } });
  await page.keyboard.press("Control+e");
  const dialog = page.getByRole("dialog", { name: "Export your website" });
  await expect(dialog.getByTestId("export-size")).toContainText("KB");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download HTML" }).click();
  const html = readFileSync(await (await download).path(), "utf8");
  expect(html).not.toMatch(/<script/i);
  expect(html).toContain('href="https://wa.me/923001234567?text=Salam!%20I%20have%20a%20question."');
  expect(html).toContain("Book a table"); // services and opening hours are still shown
  // (export strips data-* attributes, so check visible text)
  expect(html).not.toMatch(/<\/svg>\s*Add\s*</); // no "Add" order buttons
  expect(html).not.toContain("Book now"); // no booking form
  expect(html).toContain("Opening hours");
});
