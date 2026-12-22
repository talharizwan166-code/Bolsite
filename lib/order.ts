/**
 * Orders from a menu (Prompt 12.1). Pure. Prices on a menu are free text ("Rs 1,200", "Rs. 450", "PKR 900"),
 * so totals are computed from the numbers in them. The SERVER recomputes every order from the published menu:
 * the browser only says which items and how many, never prices or totals.
 */

export const MAX_ORDER_LINES = 30;
export const MAX_QTY = 50;

/** 1200 from "Rs 1,200"; 450.5 from "Rs. 450.50"; null when there is no number. */
export function parsePrice(price: string): number | null {
  const m = /(\d[\d,]*(?:\.\d+)?)/.exec(price.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** The currency word or symbol before/after the number ("Rs", "PKR", "$"); "Rs" if none. */
export function currencyOf(price: string): string {
  const before = /^\s*([^\d\s.,]+)\.?\s*\d/.exec(price);
  if (before) return before[1].replace(/\.$/, "");
  const after = /\d[\d,.]*\s*([^\d\s.,]+)\s*$/.exec(price);
  return after ? after[1] : "Rs";
}

/** "Rs 1,350" (no decimals unless needed). */
export function formatMoney(amount: number, currency = "Rs"): string {
  const rounded = Math.round(amount * 100) / 100;
  const text = rounded.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return /^[^\w\s]$/.test(currency) ? `${currency}${text}` : `${currency} ${text}`;
}

export type MenuItemLike = { name: string; price: string; orderable?: boolean };
export type OrderRequestLine = { index: number; qty: number };
export type OrderLine = { name: string; price: string; qty: number; lineTotal: number };
export type PricedOrder = { items: OrderLine[]; total: number; currency: string };

/**
 * Price a requested order against the menu. Fails when an item does not exist, is not orderable, has no
 * number in its price, or a quantity is out of range. Repeated indexes are merged.
 */
export function priceOrder(menu: MenuItemLike[], lines: OrderRequestLine[]): { ok: true; order: PricedOrder } | { ok: false; error: string } {
  if (lines.length === 0) return { ok: false, error: "empty" };
  if (lines.length > MAX_ORDER_LINES) return { ok: false, error: "too many lines" };
  const qtyByIndex = new Map<number, number>();
  for (const { index, qty } of lines) {
    if (!Number.isInteger(index) || !Number.isInteger(qty) || qty < 1) return { ok: false, error: "bad line" };
    qtyByIndex.set(index, (qtyByIndex.get(index) ?? 0) + qty);
  }
  const items: OrderLine[] = [];
  let total = 0;
  let currency: string | null = null;
  for (const [index, qty] of qtyByIndex) {
    const item = menu[index];
    if (!item || !item.orderable) return { ok: false, error: `item ${index} is not orderable` };
    if (qty > MAX_QTY) return { ok: false, error: "quantity too large" };
    const unit = parsePrice(item.price);
    if (unit === null) return { ok: false, error: `item ${index} has no price` };
    const lineTotal = Math.round(unit * qty * 100) / 100;
    total += lineTotal;
    currency ??= currencyOf(item.price);
    items.push({ name: item.name, price: item.price, qty, lineTotal });
  }
  return { ok: true, order: { items, total: Math.round(total * 100) / 100, currency: currency ?? "Rs" } };
}

/** The order as a WhatsApp message to the business. */
export function orderWhatsAppText(
  order: PricedOrder,
  customer: { name?: string; phone?: string; address?: string; pickup?: boolean; note?: string },
  labels: { intro: string; total: string; pickup: string; delivery: string; name: string; phone: string; note: string },
): string {
  const lines = [labels.intro, "", ...order.items.map((i) => `${i.qty} × ${i.name} = ${formatMoney(i.lineTotal, order.currency)}`), "", `${labels.total}: ${formatMoney(order.total, order.currency)}`];
  if (customer.name) lines.push(`${labels.name}: ${customer.name}`);
  if (customer.phone) lines.push(`${labels.phone}: ${customer.phone}`);
  lines.push(customer.pickup ? labels.pickup : `${labels.delivery}: ${customer.address ?? ""}`.trim());
  if (customer.note) lines.push(`${labels.note}: ${customer.note}`);
  return lines.join("\n");
}
