"use client";

import { create } from "zustand";

/**
 * The visitor's order on a published site, per menu section (in memory only; a reload empties it).
 * Keys are menu item indexes; values are quantities.
 */
type CartState = {
  carts: Record<string, Record<number, number>>;
  open: string | null;
  add: (section: string, index: number) => void;
  change: (section: string, index: number, delta: number) => void;
  clear: (section: string) => void;
  setOpen: (section: string | null) => void;
};

export const MAX_QTY_PER_ITEM = 50;

export const useCart = create<CartState>((set) => ({
  carts: {},
  open: null,
  add: (section, index) =>
    set((s) => {
      const cart = { ...(s.carts[section] ?? {}) };
      cart[index] = Math.min(MAX_QTY_PER_ITEM, (cart[index] ?? 0) + 1);
      return { carts: { ...s.carts, [section]: cart } };
    }),
  change: (section, index, delta) =>
    set((s) => {
      const cart = { ...(s.carts[section] ?? {}) };
      const qty = Math.min(MAX_QTY_PER_ITEM, (cart[index] ?? 0) + delta);
      if (qty <= 0) delete cart[index];
      else cart[index] = qty;
      return { carts: { ...s.carts, [section]: cart } };
    }),
  clear: (section) => set((s) => ({ carts: { ...s.carts, [section]: {} } })),
  setOpen: (open) => set({ open }),
}));

export const cartLines = (cart: Record<number, number> | undefined) =>
  Object.entries(cart ?? {})
    .map(([index, qty]) => ({ index: Number(index), qty }))
    .filter((l) => l.qty > 0)
    .sort((a, b) => a.index - b.index);
