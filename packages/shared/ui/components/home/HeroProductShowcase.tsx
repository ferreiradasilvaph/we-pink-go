"use client";

import { AppLink as Link } from "../AppLink";
import { useEffect, useState } from "react";
import type { Product } from "../../lib/types";
import { ProductImage } from "../product/ProductImage";
import { DiscountSticker } from "../product/PriceTag";
import { formatBRL } from "../../lib/money";

const INTERVAL_MS = 2000;

/**
 * A esfera do hero com o produto em destaque. Passa por todos os produtos, trocando
 * a cada 2s com um crossfade. Todas as fotos ficam montadas (empilhadas) para a troca
 * ser instantânea, sem piscar enquanto a próxima imagem carrega.
 */
export function HeroProductShowcase({ products }: { products: Product[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = products.length;

  // Pausa com o mouse/foco em cima e respeita "movimento reduzido".
  useEffect(() => {
    if (paused || count <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setActive((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearInterval(t);
  }, [paused, count]);

  if (count === 0) return null;

  return (
    <div
      className="relative mx-auto w-full max-w-[22rem] aspect-square lg:w-[46vw] lg:max-w-[34rem] xl:w-[40vw] lg:ml-auto"
      style={{ marginRight: "min(0px, calc((80rem - 100vw) / 2 - 1.5rem))" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* halo: brilho ambiente que extravasa para fora do círculo */}
      <div
        aria-hidden
        className="absolute -inset-[12%] rounded-full bg-gradient-to-br from-pink-soft via-blush to-gold/50 blur-3xl opacity-80"
      />
      {/* esfera: corpo com gradiente glossy + textura de pontinhos */}
      <div aria-hidden className="absolute inset-0 rounded-full overflow-hidden orb-sphere">
        <div className="absolute inset-0 orb-sparkle" />
      </div>

      {products.map((p, i) => {
        const isActive = i === active;
        return (
          <Link
            key={p.id}
            href={`/produto/${p.slug}`}
            aria-label={`Ver ${p.name}`}
            aria-hidden={!isActive}
            tabIndex={isActive ? 0 : -1}
            className={`absolute inset-0 z-10 grid place-items-center transition-opacity duration-500 ${
              isActive ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <div className="float relative w-[46%]">
              <ProductImage
                src={p.image}
                alt={p.name}
                name={p.name}
                className="aspect-[4/5] w-full rounded-[2rem] shadow-pop ring-8 ring-white"
                sizes="(min-width: 1024px) 22vw, 40vw"
                priority={i === 0}
              />
              <DiscountSticker
                priceCents={p.priceCents}
                compareAtPriceCents={p.compareAtPriceCents}
                className="absolute -left-5 -top-4 scale-110 origin-top-left"
              />
            </div>
            <div className="absolute -bottom-2 sm:bottom-2 inset-x-6 rounded-3xl bg-white/90 backdrop-blur p-3 flex items-center justify-between gap-2 shadow-card">
              <div className="min-w-0">
                <p className="font-bold text-sm leading-tight line-clamp-1">{p.name}</p>
                <p className="text-xs text-ink-soft">{p.volume}</p>
              </div>
              <p className="font-display font-extrabold text-lg text-pink-deep shrink-0">{formatBRL(p.priceCents)}</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
