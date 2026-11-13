"use client";

import { useState } from "react";
import { ShoppingBag, Check } from "lucide-react";
import { useCart, type CartItem } from "../../store/cart";

type Props = {
  product: Omit<CartItem, "quantity">;
  quantity?: number;
  size?: "sm" | "lg";
  className?: string;
  disabled?: boolean;
};

export function AddToCartButton({ product, quantity = 1, size = "sm", className = "", disabled }: Props) {
  const addItem = useCart((s) => s.addItem);
  const [done, setDone] = useState(false);

  const handle = () => {
    addItem(product, quantity);
    setDone(true);
    setTimeout(() => setDone(false), 1200);
  };

  const base =
    size === "lg"
      ? "h-14 px-8 text-base rounded-full font-extrabold"
      : "h-11 px-4 text-sm rounded-full font-bold";

  return (
    <button
      type="button"
      onClick={handle}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 bg-pink text-white hover:bg-pink-deep active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${base} ${className}`}
    >
      {done ? <Check className="size-5 shrink-0" /> : <ShoppingBag className="size-5 shrink-0" />}
      {disabled ? (
        "Esgotado"
      ) : done ? (
        "No carrinho"
      ) : (
        <>
          Adicionar<span className="hidden sm:inline">&nbsp;ao carrinho</span>
        </>
      )}
    </button>
  );
}
