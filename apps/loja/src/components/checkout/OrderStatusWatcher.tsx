"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@pinkgo/shared/ui/store/cart";

/** Recarrega a página de pedido a cada 5s enquanto o pagamento não é confirmado. */
export function OrderStatusWatcher() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}

/** Esvazia o carrinho quando o pedido é confirmado. */
export function ClearCartOnPaid() {
  const clear = useCart((s) => s.clear);
  useEffect(() => {
    clear();
    // Compra concluída: o próximo checkout é um novo InitiateCheckout (ver CheckoutForm).
    try {
      sessionStorage.removeItem("pinkgo-meta-initiate-checkout");
    } catch {
      /* sem sessionStorage */
    }
  }, [clear]);
  return null;
}
