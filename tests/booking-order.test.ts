import { describe, expect, it } from "vitest";
import { freeSlots, generateSlots, isBookableDate, todayIn, upcomingDates, weekdayOf, zonedInstant, type OpeningHours } from "@/lib/booking";
import { currencyOf, formatMoney, orderWhatsAppText, parsePrice, priceOrder } from "@/lib/order";
import { SiteSchema, WhatsAppProps } from "@/lib/schema";
import { parseToolCall } from "@/lib/tools";
import { fixWhatsAppPhones } from "@/lib/whatsapp-args";
import { businessWhatsApp, floatingWhatsApp, whatsappHref } from "@/lib/site-contact";
import { sampleSite } from "@/lib/sample-site";

const tenToEight = { open: "10:00", close: "20:00" };
const everyDay: OpeningHours = { mon: tenToEight, tue: tenToEight, wed: tenToEight, thu: tenToEight, fri: tenToEight, sat: tenToEight, sun: null };

describe("booking slots (Asia/Karachi)", () => {
  it("converts Karachi wall-clock time to the right instant (UTC+5, no DST)", () => {
    expect(new Date(zonedInstant("2026-12-24", "10:00")).toISOString()).toBe("2026-12-24T05:00:00.000Z");
    expect(new Date(zonedInstant("2026-06-15", "00:30")).toISOString()).toBe("2026-06-14T19:30:00.000Z");
  });

  it("knows the date in Karachi even when UTC is still the day before", () => {
    // 20:00 UTC on the 23rd = 01:00 on the 24th in Karachi.
    expect(todayIn(Date.UTC(2026, 11, 23, 20, 0))).toBe("2026-12-24");
    expect(weekdayOf("2026-12-24")).toBe("thu");
    expect(weekdayOf("2026-12-27")).toBe("sun");
  });

  it("every 30 min from opening; the service must end by closing", () => {
    const longAgo = Date.UTC(2026, 0, 1);
    const slots = generateSlots({ hours: everyDay, date: "2026-12-24", slotMinutes: 30, durationMin: 30, now: longAgo });
    expect(slots[0]).toBe("10:00");
    expect(slots.at(-1)).toBe("19:30");
    expect(slots).toHaveLength(20);
    const long = generateSlots({ hours: everyDay, date: "2026-12-24", slotMinutes: 30, durationMin: 90, now: longAgo });
    expect(long.at(-1)).toBe("18:30");
  });

  it("only future times: at 14:10 Karachi time, 14:30 is the first slot", () => {
    const now = zonedInstant("2026-12-24", "14:10");
    expect(generateSlots({ hours: everyDay, date: "2026-12-24", slotMinutes: 30, durationMin: 30, now })[0]).toBe("14:30");
  });

  it("closed days and bad dates have no slots", () => {
    expect(generateSlots({ hours: everyDay, date: "2026-12-27", slotMinutes: 30, durationMin: 30, now: 0 })).toEqual([]);
    expect(generateSlots({ hours: everyDay, date: "2026-02-30", slotMinutes: 30, durationMin: 30, now: 0 })).toEqual([]);
  });

  it("hides slots that overlap existing bookings", () => {
    const slots = ["10:00", "10:30", "11:00", "11:30", "12:00"];
    // A 60-minute booking at 10:30 blocks 10:30 and 11:00; a 30-min service at 10:00 still fits before it.
    expect(freeSlots(slots, [{ time: "10:30", durationMin: 60 }], 30)).toEqual(["10:00", "11:30", "12:00"]);
    // A 60-minute service at 10:00 would run into the 10:30 booking.
    expect(freeSlots(slots, [{ time: "10:30", durationMin: 60 }], 60)).toEqual(["11:30", "12:00"]);
  });

  it("bookable dates: from today (Karachi) up to 30 days ahead", () => {
    const now = Date.UTC(2026, 11, 23, 20, 0); // the 24th in Karachi
    expect(upcomingDates(now)[0]).toBe("2026-12-24");
    expect(isBookableDate("2026-12-24", now)).toBe(true);
    expect(isBookableDate("2026-12-23", now)).toBe(false);
    expect(isBookableDate("2027-01-22", now)).toBe(true);
    expect(isBookableDate("2027-01-23", now)).toBe(false);
  });
});

describe("order totals", () => {
  const menu = [
    { name: "Chocolate cake", price: "Rs 1,200", orderable: true },
    { name: "Chai", price: "Rs. 150", orderable: true },
    { name: "Wedding cake", price: "On request", orderable: true },
    { name: "Secret item", price: "Rs 999" },
  ];

  it("reads prices written in different ways", () => {
    expect(parsePrice("Rs 1,200")).toBe(1200);
    expect(parsePrice("Rs. 450.50")).toBe(450.5);
    expect(parsePrice("PKR 900")).toBe(900);
    expect(parsePrice("روپے ۵۰۰")).toBe(500);
    expect(parsePrice("On request")).toBeNull();
    expect(currencyOf("Rs. 150")).toBe("Rs");
    expect(currencyOf("$12")).toBe("$");
    expect(formatMoney(1350, "Rs")).toBe("Rs 1,350");
    expect(formatMoney(12.5, "$")).toBe("$12.5");
  });

  it("prices an order from the menu and merges repeated items", () => {
    const r = priceOrder(menu, [{ index: 0, qty: 1 }, { index: 1, qty: 2 }, { index: 1, qty: 1 }]);
    expect(r).toEqual({
      ok: true,
      order: {
        items: [
          { name: "Chocolate cake", price: "Rs 1,200", qty: 1, lineTotal: 1200 },
          { name: "Chai", price: "Rs. 150", qty: 3, lineTotal: 450 },
        ],
        total: 1650,
        currency: "Rs",
      },
    });
  });

  it("refuses items that are not orderable, have no price, or do not exist, and silly quantities", () => {
    expect(priceOrder(menu, [{ index: 3, qty: 1 }]).ok).toBe(false);
    expect(priceOrder(menu, [{ index: 2, qty: 1 }]).ok).toBe(false);
    expect(priceOrder(menu, [{ index: 9, qty: 1 }]).ok).toBe(false);
    expect(priceOrder(menu, [{ index: 0, qty: 51 }]).ok).toBe(false);
    expect(priceOrder(menu, [{ index: 0, qty: 0 }]).ok).toBe(false);
    expect(priceOrder(menu, []).ok).toBe(false);
  });

  it("formats the order as a WhatsApp message", () => {
    const r = priceOrder(menu, [{ index: 0, qty: 1 }, { index: 1, qty: 2 }]);
    if (!r.ok) throw new Error("expected ok");
    const text = orderWhatsAppText(r.order, { name: "Ali", phone: "0300 1112223", pickup: false, address: "House 5, DHA" }, {
      intro: "Hello! I would like to order:", total: "Total", pickup: "Pickup", delivery: "Delivery", name: "Name", phone: "Phone", note: "Note",
    });
    expect(text).toBe("Hello! I would like to order:\n\n1 × Chocolate cake = Rs 1,200\n2 × Chai = Rs 300\n\nTotal: Rs 1,500\nName: Ali\nPhone: 0300 1112223\nDelivery: House 5, DHA");
  });
});

describe("new sections in the schema and the agent's tools", () => {
  const whatsapp = { type: "whatsapp", props: { phone: "+923001234567", message: "Salam! I have a question.", label: "Chat on WhatsApp", display: "floating" } };
  const booking = {
    type: "booking",
    props: { title: "Book a haircut", services: [{ name: "Haircut", durationMin: 30, price: "Rs 800" }], openingHours: everyDay, slotMinutes: 30 },
  };

  it("add_section accepts a valid WhatsApp section and a booking section", () => {
    expect(parseToolCall({ id: "1", name: "add_section", args: whatsapp }).ok).toBe(true);
    expect(parseToolCall({ id: "2", name: "add_section", args: booking }).ok).toBe(true);
  });

  it("a local number is rewritten to international format before validation", () => {
    const fixed = fixWhatsAppPhones("add_section", { ...whatsapp, props: { ...whatsapp.props, phone: "0300 1234567" } }, sampleSite) as typeof whatsapp;
    expect(fixed.props.phone).toBe("+923001234567");
    expect(parseToolCall({ id: "3", name: "add_section", args: fixed }).ok).toBe(true);
    // Without the fix, the section schema rejects it with a clear message.
    const raw = WhatsAppProps.safeParse({ ...whatsapp.props, phone: "0300 1234567" });
    expect(raw.error?.issues[0].message).toBe("Use international format, e.g. +923001234567");
  });

  it("the fix also applies to update_section_props on a WhatsApp section, and leaves other sections alone", () => {
    const site = SiteSchema.parse({ ...sampleSite, sections: [...sampleSite.sections, { id: "sec_wa01", style: { align: "center", padding: "md" }, ...whatsapp }] });
    expect(fixWhatsAppPhones("update_section_props", { sectionId: "sec_wa01", props: { phone: "0333-7654321" } }, site)).toEqual({ sectionId: "sec_wa01", props: { phone: "+923337654321" } });
    const contact = sampleSite.sections.find((s) => s.type === "contact")!;
    const args = { sectionId: contact.id, props: { phone: "0300 1234567" } };
    expect(fixWhatsAppPhones("update_section_props", args, site)).toBe(args);
  });

  it("rejects bad booking data", () => {
    const badHours = { ...booking, props: { ...booking.props, openingHours: { ...everyDay, mon: { open: "20:00", close: "10:00" } } } };
    const badTime = { ...booking, props: { ...booking.props, openingHours: { ...everyDay, tue: { open: "10am", close: "8pm" } } } };
    const noServices = { ...booking, props: { ...booking.props, services: [] } };
    for (const args of [badHours, badTime, noServices]) {
      const site = { ...sampleSite, sections: [...sampleSite.sections, { id: "sec_bk01", style: { align: "center", padding: "lg" }, ...args }] };
      expect(SiteSchema.safeParse(site).success).toBe(false);
    }
  });

  it("menu items can be orderable", () => {
    const menu = sampleSite.sections.find((s) => s.type === "menu")!;
    expect(parseToolCall({ id: "5", name: "update_list_item", args: { sectionId: menu.id, listKey: "items", index: 0, value: { orderable: true } } }).ok).toBe(true);
  });

  it("site helpers: floating button, business number, wa.me link", () => {
    const site = SiteSchema.parse({ ...sampleSite, sections: [...sampleSite.sections, { id: "sec_wa01", style: { align: "center", padding: "md" }, ...whatsapp }] });
    expect(floatingWhatsApp(site)?.id).toBe("sec_wa01");
    expect(businessWhatsApp(site)).toBe("923001234567");
    expect(whatsappHref(whatsapp.props)).toBe("https://wa.me/923001234567?text=Salam!%20I%20have%20a%20question.");
    expect(floatingWhatsApp(sampleSite)).toBeNull();
  });
});

describe("set_menu_ordering", () => {
  it("turns ordering on and off for every menu item in one undoable step, and only for menus", async () => {
    const { applyOperation } = await import("@/lib/operations");
    const menu = sampleSite.sections.find((s) => s.type === "menu")!;
    const on = applyOperation(sampleSite, { op: "set_menu_ordering", args: { sectionId: menu.id, orderable: true } });
    const items = (on.sections.find((s) => s.id === menu.id)!.props as { items: { orderable?: boolean }[] }).items;
    expect(items.every((i) => i.orderable === true)).toBe(true);
    const off = applyOperation(on, { op: "set_menu_ordering", args: { sectionId: menu.id, orderable: false } });
    expect(off).toEqual(sampleSite);
    const hero = sampleSite.sections.find((s) => s.type === "hero")!;
    expect(() => applyOperation(sampleSite, { op: "set_menu_ordering", args: { sectionId: hero.id, orderable: true } })).toThrow(/not a menu/);
    expect(parseToolCall({ id: "9", name: "set_menu_ordering", args: { sectionId: menu.id, orderable: true } }).ok).toBe(true);
  });
});
