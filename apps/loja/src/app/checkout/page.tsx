import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { getDotfyMode } from "@/lib/dotfy";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Finalizar compra" };

export default function CheckoutPage() {
  const mode = getDotfyMode();
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <h1 className="font-display font-extrabold text-4xl sm:text-5xl mb-2">Finalizar compra</h1>
      <p className="text-ink-soft mb-8">
        Preencha seus dados e você será levado ao pagamento seguro da Dotfy.
      </p>
      <CheckoutForm mode={mode} />
    </div>
  );
}
