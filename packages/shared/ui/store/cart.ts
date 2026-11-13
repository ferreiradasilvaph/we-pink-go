"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type CartItem = {
  productId: string;
  slug: string;
  name: string;
  volume: string;
  image: string;
  priceCents: number;
  compareAtPriceCents?: number | null;
  quantity: number;
};

type CartState = {
  items: CartItem[];
  isOpen: boolean;
  lastAdded: string | null;
  hydrated: boolean;

  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
  toggle: () => void;
  setHydrated: (v: boolean) => void;
};

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      lastAdded: null,
      hydrated: false,

      addItem: (item, quantity = 1) => {
        const items = [...get().items];
        const idx = items.findIndex((i) => i.productId === item.productId);
        if (idx >= 0) {
          items[idx] = { ...items[idx], quantity: Math.min(99, items[idx].quantity + quantity) };
        } else {
          items.push({ ...item, quantity });
        }
        set({ items, isOpen: true, lastAdded: item.productId });
      },

      removeItem: (productId) =>
        set({ items: get().items.filter((i) => i.productId !== productId) }),

      setQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          set({ items: get().items.filter((i) => i.productId !== productId) });
          return;
        }
        set({
          items: get().items.map((i) =>
            i.productId === productId ? { ...i, quantity: Math.min(99, quantity) } : i,
          ),
        });
      },

      clear: () => set({ items: [], lastAdded: null }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false, lastAdded: null }),
      toggle: () => set({ isOpen: !get().isOpen }),
      setHydrated: (v) => set({ hydrated: v }),
    }),
    {
      name: "pinkgo-cart",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ items: s.items }),
      onRehydrateStorage: () => (state) => state?.setHydrated(true),
    },
  ),
);

export function cartSubtotal(items: CartItem[]) {
  return items.reduce((acc, i) => acc + i.priceCents * i.quantity, 0);
}

export function cartCount(items: CartItem[]) {
  return items.reduce((acc, i) => acc + i.quantity, 0);
}

export function cartSavings(items: CartItem[]) {
  return items.reduce((acc, i) => {
    if (!i.compareAtPriceCents || i.compareAtPriceCents <= i.priceCents) return acc;
    return acc + (i.compareAtPriceCents - i.priceCents) * i.quantity;
  }, 0);
}
