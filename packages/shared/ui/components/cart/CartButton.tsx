"use client";

import { ShoppingBag } from "lucide-react";
import { useCart, cartCount } from "../../store/cart";

export function CartButton() {
  const items = useCart((s) => s.items);
  const open = useCart((s) => s.open);
  const hydrated = useCart((s) => s.hydrated);
  const count = hydrated ? cartCount(items) : 0;

  return (
    <button
      type="button"
      onClick={open}
      className="relative inline-flex items-center gap-2 h-10 px-3 rounded-full bg-pink text-white font-bold text-sm hover:bg-pink-deep"
      aria-label={`Abrir carrinho, ${count} ${count === 1 ? "item" : "itens"}`}
    >
      <ShoppingBag className="size-5" />
      <span className="hidden sm:inline">Carrinho</span>
      {count > 0 && (
        <span
          key={count}
          className="pop absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-gold text-ink text-xs font-extrabold grid place-items-center"
        >
          {count}
        </span>
      )}
    </button>
  );
}
