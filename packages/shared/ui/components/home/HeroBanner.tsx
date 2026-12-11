"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "../../lib/types";
import { formatBRL, installmentCents } from "../../lib/money";

const INSTALLMENTS = 6;
const INTERVAL_MS = 4500;

export type HeroSlide = { kit: Product; items: Product[] };

/**
 * Banner do topo da home: um kit em destaque com três produtos da mesma linha sobre um pedestal.
 * Alterna entre as linhas (`slides`) a cada 4,5s, com crossfade; pausa com o mouse ou o foco em cima e
 * respeita "movimento reduzido". Arte própria da loja, montada em código com as fotos do catálogo: preço
 * e parcelas saem do produto `kit`, então o banner nunca anuncia um valor diferente do que está à venda.
 */
export function HeroBanner({ slides, href = "/categoria/kits" }: { slides: HeroSlide[]; href?: string }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (paused || count <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setActive((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearInterval(t);
  }, [paused, count]);

  if (count === 0) return null;
  const { kit } = slides[active % count];
  const installment = formatBRL(installmentCents(kit.priceCents, INSTALLMENTS)).replace("R$", "").trim();
  const [reais, centavos] = installment.split(",");
  const line = kit.name.replace(/^Kit\s+Linha\s+/i, "");

  return (
    <section
      className="relative overflow-hidden bg-[linear-gradient(115deg,#ff2f97_0%,#ff5cab_45%,#ff8cc4_100%)] text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* Manchas suaves de fundo */}
      <div aria-hidden className="absolute -left-24 -top-24 size-80 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="absolute left-1/3 -bottom-32 size-96 rounded-full bg-pink-deep/30 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 grid items-center gap-8 lg:grid-cols-[1fr_1.15fr] pt-10 lg:pt-0 lg:min-h-[30rem]">
        {/* Texto */}
        <div className="relative z-10 text-center lg:text-left lg:py-14">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-sm font-semibold backdrop-blur">
            <span aria-hidden className="size-2 rounded-full bg-gold" />
            Kits especiais
          </p>
          <h1 className="mt-5 font-display font-extrabold leading-[0.95] text-[clamp(2.75rem,7vw,5.25rem)] text-white">
            a linha inteira
            <br />
            num <span className="text-gold">kit só</span>
          </h1>
          <p className="mt-5 mx-auto lg:mx-0 max-w-md text-lg text-white/90 leading-relaxed">
            Colônia, body splash e body cream da linha {line}, juntos e por menos do que comprando separado.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-3">
            <Link
              href={href}
              className="inline-flex h-14 items-center px-8 rounded-full bg-white text-pink-deep font-extrabold text-base shadow-pop hover:bg-rosewater"
            >
              Ver todos os kits
            </Link>
            <Link href={`/produto/${kit.slug}`} className="font-bold text-white underline-offset-4 hover:underline">
              Kit {line}
            </Link>
          </div>
        </div>

        {/* Produtos sobre o pedestal */}
        <div className="relative h-[22rem] sm:h-[26rem] lg:h-[30rem] lg:self-end">
          {/* Arco claro atrás dos produtos */}
          <div
            aria-hidden
            className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[112%] max-w-[46rem] aspect-square rounded-full bg-[#ffd9ea] translate-y-[38%]"
          />
          {/* Pedestal */}
          <div
            aria-hidden
            className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[92%] max-w-[38rem] h-24 rounded-[50%] bg-[#ffb6d7] translate-y-1/2"
          />
          <div
            aria-hidden
            className="absolute left-1/2 bottom-6 -translate-x-1/2 w-[86%] max-w-[35rem] h-16 rounded-[50%] bg-[#ffe9f3] shadow-[0_18px_30px_-12px_rgba(216,0,111,0.35)]"
          />

          {/* Fotos: o fundo branco some sobre o arco claro (multiply) */}
          {slides.map((slide, si) => (
            <div
              key={slide.kit.id}
              aria-hidden={si !== active}
              className={`absolute inset-x-0 bottom-9 flex items-end justify-center gap-1 sm:gap-3 px-2 transition-opacity duration-700 ${
                si === active ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              {slide.items.slice(0, 3).map((p, i) => (
                <Link
                  key={p.id}
                  href={`/produto/${p.slug}`}
                  aria-label={p.name}
                  tabIndex={si === active ? 0 : -1}
                  className={`relative aspect-[4/5] transition-transform hover:-translate-y-2 ${
                    i === 1 ? "w-[36%] max-w-[15rem]" : "w-[30%] max-w-[12.5rem]"
                  }`}
                >
                  <Image
                    src={p.image}
                    alt={p.name}
                    fill
                    priority={si === 0}
                    sizes="(min-width: 1024px) 15rem, 33vw"
                    className="object-contain object-bottom mix-blend-multiply"
                  />
                </Link>
              ))}
            </div>
          ))}

          {/* Selo de preço */}
          <Link
            href={`/produto/${kit.slug}`}
            className="absolute left-0 sm:left-4 top-2 sm:top-6 size-32 sm:size-40 rounded-full bg-pink-deep ring-4 ring-white/80 shadow-pop grid place-items-center text-center -rotate-6 hover:rotate-0 transition-transform"
          >
            <span className="leading-none">
              <span className="block text-[11px] sm:text-xs font-semibold text-white/90">kit por apenas</span>
              <span className="mt-1 flex items-start justify-center font-display font-extrabold">
                <span className="mt-1 mr-1 text-[11px] sm:text-xs leading-tight text-left">
                  {INSTALLMENTS}x
                  <br />
                  R$
                </span>
                <span className="text-4xl sm:text-5xl">{reais}</span>
                <span className="mt-1 text-sm sm:text-base">,{centavos}</span>
              </span>
              <span className="mt-1 block text-[11px] sm:text-xs text-white/90">
                ou <strong>{formatBRL(kit.priceCents)}</strong> à vista
              </span>
            </span>
          </Link>

          {/* Indicadores */}
          {count > 1 && (
            <div className="absolute right-2 sm:right-4 top-4 flex gap-1.5">
              {slides.map((slide, si) => (
                <button
                  key={slide.kit.id}
                  type="button"
                  onClick={() => setActive(si)}
                  aria-label={`Mostrar ${slide.kit.name}`}
                  aria-current={si === active}
                  className={`h-2.5 rounded-full transition-all ${si === active ? "w-7 bg-white" : "w-2.5 bg-white/50 hover:bg-white/80"}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
