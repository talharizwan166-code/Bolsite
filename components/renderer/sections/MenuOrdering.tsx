"use client";

import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cartLines, useCart } from "@/lib/cart-store";
import { formatMoney, orderWhatsAppText, priceOrder, type MenuItemLike } from "@/lib/order";
import { HONEYPOT_FIELD, type SubmissionError } from "@/lib/submission-schema";
import { cn } from "@/lib/utils";
import { useLiveMode } from "../live";
import type { SiteText } from "../site-words";

const fieldStyle = {
  background: "var(--site-bg)",
  border: "1px solid color-mix(in oklab, var(--site-text) 14%, transparent)",
  borderRadius: "calc(var(--site-radius-card) * 0.6)",
  color: "var(--site-text)",
} as const;
const solid = { background: "var(--site-primary)", color: "var(--site-primary-fg)", borderRadius: "var(--site-radius)" } as const;

/**
 * "Add" on an orderable menu item. Published page: adds to the visitor's order. Editor: a still preview of the
 * button. Exported HTML / mini previews: nothing (ordering needs BolSite's server).
 */
export function OrderButton({ sectionId, index, text, name }: { sectionId: string; index: number; text: SiteText; name: string }) {
  const { mode } = useLiveMode();
  const qty = useCart((s) => s.carts[sectionId]?.[index] ?? 0);
  if (mode !== "published" && mode !== "editor") return null;
  return (
    <button
      type="button"
      onClick={mode === "published" ? () => useCart.getState().add(sectionId, index) : undefined}
      aria-label={`${text.add}: ${name}`}
      data-testid="order-add"
      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-[filter] hover:brightness-110"
      style={solid}
    >
      <Plus className="size-3.5" aria-hidden /> {text.add}
      {qty > 0 && <span className="ms-1 rounded-full bg-white/25 px-1.5 tabular-nums">{qty}</span>}
    </button>
  );
}

type Props = { sectionId: string; items: MenuItemLike[]; text: SiteText; whatsapp: string | null; liftForWhatsApp: boolean };

/** The visitor's order: a bar at the bottom when something is in it, opening a small checkout. Published pages only. */
export function OrderCart({ sectionId, items, text, whatsapp, liftForWhatsApp }: Props) {
  const { mode, endpoint } = useLiveMode();
  const cart = useCart((s) => s.carts[sectionId]);
  const open = useCart((s) => s.open === sectionId);
  const [pickup, setPickup] = useState(true);
  const [status, setStatus] = useState<{ s: "idle" | "sending" | "sent" } | { s: "error"; error: keyof SiteText }>({ s: "idle" });
  const openedAt = useRef(0);
  const honeypot = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    openedAt.current = Date.now();
    dialogRef.current?.focus(); // move focus into the modal
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useCart.getState().setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (mode !== "published" || !endpoint) return null;
  const lines = cartLines(cart);
  const priced = lines.length ? priceOrder(items, lines) : null;
  const order = priced?.ok ? priced.order : null;
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const { change, setOpen, clear } = useCart.getState();

  const customer = () => {
    const f = form.current ? new FormData(form.current) : new FormData();
    const get = (k: string) => String(f.get(k) ?? "").trim();
    return { name: get("name"), phone: get("phone"), address: get("address"), note: get("note"), pickup };
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!order || status.s === "sending") return;
    setStatus({ s: "sending" });
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ kind: "order", section: sectionId, items: lines, ...customer(), [HONEYPOT_FIELD]: honeypot.current?.value ?? "", _ts: openedAt.current }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: SubmissionError };
      if (body.ok) {
        clear(sectionId);
        setStatus({ s: "sent" });
      } else setStatus({ s: "error", error: body.error === "rateLimited" ? "errorRateLimited" : body.error === "invalid" ? "errorInvalid" : "errorUnavailable" });
    } catch {
      setStatus({ s: "error", error: "errorServer" });
    }
  };

  const whatsappHref = () => {
    if (!order || !whatsapp) return "#";
    const message = orderWhatsAppText(order, customer(), {
      intro: text.orderIntro,
      total: text.total,
      pickup: text.pickup,
      delivery: text.delivery,
      name: text.name,
      phone: text.phone,
      note: text.note,
    });
    return `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`;
  };

  return (
    <>
      {count > 0 && !open && (
        <button
          type="button"
          onClick={() => {
            setStatus({ s: "idle" });
            setOpen(sectionId);
          }}
          data-testid="order-bar"
          className={cn("fixed inset-x-4 z-40 mx-auto flex max-w-md items-center gap-3 px-5 py-3.5 text-sm font-semibold shadow-xl", liftForWhatsApp ? "bottom-24" : "bottom-5")}
          style={solid}
        >
          <ShoppingBag className="size-4" aria-hidden />
          {text.viewOrder}
          <span className="rounded-full bg-white/25 px-2 tabular-nums">{count}</span>
          {order && (
            <span className="ms-auto tabular-nums" dir="ltr">
              {formatMoney(order.total, order.currency)}
            </span>
          )}
        </button>
      )}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 @xl:items-center" onClick={() => setOpen(null)}>
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={text.yourOrder}
            data-testid="order-dialog"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 text-start shadow-2xl outline-none"
            style={{ background: "var(--site-bg)", color: "var(--site-text)", borderRadius: "var(--site-radius-card)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">{text.yourOrder}</h3>
              <button type="button" onClick={() => setOpen(null)} aria-label={text.close} className="grid size-8 place-items-center rounded-full hover:opacity-70">
                <X className="size-4" aria-hidden />
              </button>
            </div>

            {status.s === "sent" ? (
              <p className="py-6 text-center font-semibold" role="status" data-testid="order-sent">
                {text.orderSent}
              </p>
            ) : lines.length === 0 ? (
              <p className="py-6 text-center text-sm">{text.emptyOrder}</p>
            ) : (
              <form ref={form} onSubmit={onSubmit} className="grid gap-4">
                <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
                  <label>
                    Company
                    <input ref={honeypot} name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
                  </label>
                </div>
                <ul className="grid gap-2">
                  {lines.map(({ index, qty }) => (
                    <li key={index} className="flex items-center gap-3 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium" dir="auto">
                        {items[index]?.name}
                      </span>
                      <button type="button" aria-label={text.less} onClick={() => change(sectionId, index, -1)} className="grid size-7 place-items-center" style={fieldStyle}>
                        <Minus className="size-3.5" aria-hidden />
                      </button>
                      <span className="w-6 text-center tabular-nums">{qty}</span>
                      <button type="button" aria-label={text.more} onClick={() => change(sectionId, index, 1)} className="grid size-7 place-items-center" style={fieldStyle}>
                        <Plus className="size-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
                {order && (
                  <p className="flex justify-between border-t pt-3 font-bold" style={{ borderColor: "color-mix(in oklab, var(--site-text) 15%, transparent)" }}>
                    <span>{text.total}</span>
                    <span dir="ltr" data-testid="order-total">
                      {formatMoney(order.total, order.currency)}
                    </span>
                  </p>
                )}
                <input name="name" required maxLength={80} autoComplete="name" placeholder={text.yourName} aria-label={text.yourName} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
                <input name="phone" type="tel" required maxLength={30} autoComplete="tel" placeholder={text.yourPhone} aria-label={text.yourPhone} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
                <div className="grid gap-2 text-sm" role="radiogroup" aria-label={text.delivery}>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="fulfilment" checked={pickup} onChange={() => setPickup(true)} /> {text.pickup}
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="fulfilment" checked={!pickup} onChange={() => setPickup(false)} /> {text.delivery}
                  </label>
                </div>
                {!pickup && (
                  <textarea name="address" required maxLength={300} rows={2} placeholder={text.deliveryAddress} aria-label={text.deliveryAddress} className="resize-none px-4 py-3 text-sm outline-none" style={fieldStyle} />
                )}
                <input name="note" maxLength={500} placeholder={text.noteOptional} aria-label={text.noteOptional} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
                <button type="submit" disabled={!order || status.s === "sending"} className="px-6 py-3 text-sm font-semibold disabled:opacity-60" style={solid}>
                  {status.s === "sending" ? text.sending : text.placeOrder}
                </button>
                {whatsapp && order && (
                  <a
                    href={`https://wa.me/${whatsapp}`}
                    onClick={(e) => {
                      // Built at click time so it includes what the visitor typed.
                      e.currentTarget.href = whatsappHref();
                    }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-6 py-3 text-center text-sm font-semibold text-white"
                    style={{ background: "#0F7A36", borderRadius: "var(--site-radius)" }}
                    data-testid="order-whatsapp"
                  >
                    {text.orderOnWhatsApp}
                  </a>
                )}
                {status.s === "error" && (
                  <p role="alert" className="text-sm font-medium" style={{ color: "#b91c1c" }}>
                    {text[status.error]}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
