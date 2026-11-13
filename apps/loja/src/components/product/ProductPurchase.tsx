"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { QuantityStepper } from "@/components/cart/QuantityStepper";
import { useCart, type CartItem } from "@/store/cart";

export function ProductPurchase({
  product,
  soldOut,
}: {
  product: Omit<CartItem, "quantity">;
  soldOut: boolean;
}) {
  const [qty, setQty] = useState(1);
  const addItem = useCart((s) => s.addItem);
  const close = useCart((s) => s.close);
  const router = useRouter();

  const buyNow = () => {
    addItem(product, qty);
    close();
    router.push("/checkout");
  };

  return (
    <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
      <QuantityStepper value={Math.max(1, qty)} onChange={(n) => setQty(Math.max(1, n))} size="md" />
      <AddToCartButton product={product} quantity={qty} size="lg" disabled={soldOut} className="flex-1" />
      <button
        type="button"
        onClick={buyNow}
        disabled={soldOut}
        className="h-14 px-6 rounded-full border-2 border-ink font-extrabold hover:bg-blush disabled:opacity-50"
      >
        Comprar agora
      </button>
    </div>
  );
}
