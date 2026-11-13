import type { Metadata } from "next";
import { CartPageContent } from "@pinkgo/shared/ui/components/cart/CartPageContent";

export const metadata: Metadata = { title: "Carrinho" };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10">
      <h1 className="font-display font-extrabold text-4xl sm:text-5xl mb-8">Seu carrinho</h1>
      <CartPageContent />
    </div>
  );
}
