"use client";

import { AppLink as Link } from "../AppLink";
import { Trash2 } from "lucide-react";
import { useCart, cartSubtotal, cartSavings } from "../../store/cart";
import { formatBRL, formatInstallments, FREE_SHIPPING_THRESHOLD_CENTS } from "../../lib/money";
import { ProductImage } from "../product/ProductImage";
import { QuantityStepper } from "./QuantityStepper";

export function CartPageContent() {
  const { items, setQuantity, removeItem, hydrated } = useCart();
  const subtotal = cartSubtotal(items);
  const savings = cartSavings(items);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : 1990;

  if (!hydrated) return <p className="text-ink-soft">Carregando carrinho...</p>;

  if (items.length === 0) {
    return (
      <div className="rounded-blob bg-white p-12 text-center space-y-4">
        <p className="font-display font-bold text-2xl">Seu carrinho está vazio</p>
        <Link href="/produtos" className="inline-flex h-12 px-8 items-center rounded-full bg-pink text-white font-bold">
          Continuar comprando
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <ul className="divide-y divide-pink-soft bg-white rounded-blob px-5">
        {items.map((item) => (
          <li key={item.productId} className="py-5 flex gap-4">
            <Link href={`/produto/${item.slug}`}>
              <ProductImage src={item.image} alt={item.name} name={item.name} className="size-24 rounded-2xl" sizes="96px" />
            </Link>
            <div className="flex-1 min-w-0">
              <Link href={`/produto/${item.slug}`} className="font-bold hover:text-pink-deep">
                {item.name}
              </Link>
              <p className="text-xs text-ink-soft">{item.volume}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <QuantityStepper value={item.quantity} onChange={(q) => setQuantity(item.productId, q)} />
                <p className="font-extrabold text-pink-deep text-lg">{formatBRL(item.priceCents * item.quantity)}</p>
              </div>
            </div>
            <button
              onClick={() => removeItem(item.productId)}
              className="self-start size-9 grid place-items-center rounded-full hover:bg-blush text-ink-soft"
              aria-label={`Remover ${item.name}`}
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>

      <aside className="bg-white rounded-blob p-6 space-y-4 h-fit lg:sticky lg:top-28">
        <h2 className="font-display font-bold text-2xl">Resumo</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatBRL(subtotal)}</dd></div>
          {savings > 0 && (
            <div className="flex justify-between text-pink-deep"><dt>Economia</dt><dd>-{formatBRL(savings)}</dd></div>
          )}
          <div className="flex justify-between">
            <dt>Frete</dt>
            <dd>{shipping === 0 ? "Grátis" : formatBRL(shipping)}</dd>
          </div>
          <div className="flex justify-between items-baseline border-t border-pink-soft pt-3">
            <dt className="font-bold">Total</dt>
            <dd className="text-right">
              <span className="font-display font-extrabold text-2xl">{formatBRL(subtotal + shipping)}</span>
              <p className="text-xs text-ink-soft">{formatInstallments(subtotal + shipping)}</p>
            </dd>
          </div>
        </dl>
        <Link href="/checkout" className="flex h-12 items-center justify-center rounded-full bg-pink text-white font-bold hover:bg-pink-deep shadow-pop">
          Finalizar compra
        </Link>
        <Link href="/produtos" className="flex h-11 items-center justify-center rounded-full border-2 border-ink font-bold hover:bg-blush">
          Continuar comprando
        </Link>
      </aside>
    </div>
  );
}
