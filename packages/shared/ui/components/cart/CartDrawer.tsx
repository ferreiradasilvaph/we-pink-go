"use client";

import { useEffect } from "react";
import { AppLink as Link } from "../AppLink";
import { X, Trash2, Truck } from "lucide-react";
import { useCart, cartSubtotal, cartSavings } from "../../store/cart";
import { formatBRL, formatInstallments, FREE_SHIPPING_THRESHOLD_CENTS } from "../../lib/money";
import { ProductImage } from "../product/ProductImage";
import { QuantityStepper } from "./QuantityStepper";

export function CartDrawer() {
  const { items, isOpen, close, setQuantity, removeItem, lastAdded } = useCart();
  const subtotal = cartSubtotal(items);
  const savings = cartSavings(items);
  const missingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - subtotal);
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD_CENTS) * 100);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, close]);

  if (!isOpen) return null;

  const justAdded = items.find((i) => i.productId === lastAdded);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Carrinho">
      <button aria-label="Fechar carrinho" className="absolute inset-0 bg-ink/45 fade-in" onClick={close} />

      <aside className="drawer-enter absolute inset-y-0 right-0 w-full max-w-md bg-rosewater shadow-2xl flex flex-col">
        <header className="flex items-center justify-between px-5 h-16 border-b border-pink-soft">
          <h2 className="font-display font-extrabold text-xl">
            {justAdded ? "Adicionado ao carrinho" : "Seu carrinho"}
          </h2>
          <button
            type="button"
            onClick={close}
            className="size-10 grid place-items-center rounded-full hover:bg-blush"
            aria-label="Fechar"
          >
            <X className="size-5" />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex-1 grid place-items-center p-8 text-center">
            <div className="space-y-4">
              <p className="font-display font-bold text-2xl">Seu carrinho está vazio</p>
              <p className="text-ink-soft text-sm">
                Os body splashes estão por R$ 29,90. Só dizendo.
              </p>
              <button
                onClick={close}
                className="inline-flex h-11 px-6 items-center rounded-full bg-pink text-white font-bold hover:bg-pink-deep"
              >
                Continuar comprando
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="px-5 py-3 border-b border-pink-soft bg-white/60">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Truck className="size-4 text-pink" />
                {missingForFreeShipping > 0 ? (
                  <span>
                    Faltam <strong className="text-pink-deep">{formatBRL(missingForFreeShipping)}</strong> para o
                    frete grátis
                  </span>
                ) : (
                  <span className="text-pink-deep">Você ganhou frete grátis</span>
                )}
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-pink-soft overflow-hidden">
                <div className="h-full bg-pink transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
            </div>

            <ul className="flex-1 overflow-y-auto divide-y divide-pink-soft px-5">
              {items.map((item) => (
                <li key={item.productId} className="py-4 flex gap-4">
                  <Link href={`/produto/${item.slug}`} onClick={close} className="shrink-0">
                    <ProductImage
                      src={item.image}
                      alt={item.name}
                      name={item.name}
                      className="size-20 rounded-2xl"
                      sizes="80px"
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/produto/${item.slug}`}
                      onClick={close}
                      className="font-bold text-sm leading-snug line-clamp-2 hover:text-pink-deep"
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs text-ink-soft">{item.volume}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <QuantityStepper
                        value={item.quantity}
                        onChange={(q) => setQuantity(item.productId, q)}
                        label={`Quantidade de ${item.name}`}
                      />
                      <div className="text-right">
                        {item.compareAtPriceCents && item.compareAtPriceCents > item.priceCents && (
                          <p className="text-xs text-ink-soft line-through">
                            {formatBRL(item.compareAtPriceCents * item.quantity)}
                          </p>
                        )}
                        <p className="font-extrabold text-pink-deep">
                          {formatBRL(item.priceCents * item.quantity)}
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.productId)}
                    className="self-start size-8 grid place-items-center rounded-full text-ink-soft hover:bg-blush hover:text-pink-deep"
                    aria-label={`Remover ${item.name}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>

            <footer className="border-t border-pink-soft p-5 space-y-3 bg-white">
              {savings > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-ink-soft">Você está economizando</span>
                  <span className="font-bold text-pink-deep">{formatBRL(savings)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline">
                <span className="font-semibold">Subtotal</span>
                <div className="text-right">
                  <span className="font-display font-extrabold text-2xl">{formatBRL(subtotal)}</span>
                  <p className="text-xs text-ink-soft">{formatInstallments(subtotal)}</p>
                </div>
              </div>
              <Link
                href="/checkout"
                onClick={close}
                className="flex h-12 items-center justify-center rounded-full bg-pink text-white font-bold hover:bg-pink-deep shadow-pop"
              >
                Finalizar compra
              </Link>
              <button
                type="button"
                onClick={close}
                className="w-full h-11 rounded-full border-2 border-ink font-bold hover:bg-blush"
              >
                Continuar comprando
              </button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
