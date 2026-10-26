import Link from "next/link";
import type { Product } from "@prisma/client";
import { ProductImage } from "@/components/product/ProductImage";
import { DiscountSticker } from "@/components/product/PriceTag";
import { formatBRL } from "@/lib/money";

/**
 * Hero: a palavra gigante à esquerda e, à direita, uma "prateleira" de três produtos.
 * O principal fica grande e flutuando; dois satélites coloridos entram atrás e na frente,
 * inclinados, para dar profundidade e cor ao frasco branco do Heaven.
 */
export function Hero({ product, satellites = [] }: { product: Product | null; satellites?: (Product | null)[] }) {
  const [back, front] = satellites.filter((p): p is Product => Boolean(p));

  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-10 pb-16 sm:pt-16 sm:pb-24 grid gap-14 lg:grid-cols-[1.1fr_0.9fr] items-center">
        <div className="relative z-10">
          <p className="font-semibold text-pink-deep">Seu único e essencial</p>
          <h1 className="font-display font-extrabold leading-[0.9] text-[clamp(4rem,14vw,10rem)] text-ink">
            mundo
            <br />
            <span className="text-pink">rosa</span>
          </h1>
          <p className="mt-6 max-w-md text-lg text-ink-soft leading-relaxed">
            Colônias, body splashes, cremes e o shampoo a seco que salva o dia, com até 50% off. Cheiro que entra na
            sala antes de você.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/categoria/body-splash"
              className="inline-flex h-14 items-center px-8 rounded-full bg-pink text-white font-extrabold text-base shadow-pop hover:bg-pink-deep"
            >
              Body splash por {formatBRL(2990)}
            </Link>
            <Link
              href="/categoria/perfumaria"
              className="inline-flex h-14 items-center px-8 rounded-full border-2 border-ink font-extrabold text-base hover:bg-blush"
            >
              Ver perfumaria
            </Link>
          </div>
        </div>

        {product && (
          <div className="relative justify-self-center w-full max-w-lg px-12 sm:px-24 py-10">
            {/* disco de cor atrás da prateleira */}
            <div
              aria-hidden
              className="absolute inset-x-4 top-6 bottom-2 rounded-[45%_55%_50%_50%/55%_45%_55%_45%] bg-gradient-to-br from-pink-soft via-blush to-gold/70"
            />

            {back && (
              <Link
                href={`/produto/${back.slug}`}
                aria-label={`Ver ${back.name}`}
                className="hero-satellite absolute -left-1 top-4 sm:-left-2 sm:top-2 w-24 sm:w-44 z-0 -rotate-[9deg] transition-transform hover:-rotate-[5deg] hover:scale-105"
              >
                <ProductImage
                  src={back.image}
                  alt={back.name}
                  name={back.name}
                  className="aspect-[4/5] w-full rounded-[1.75rem] shadow-card ring-4 ring-white"
                  sizes="(min-width: 640px) 176px, 128px"
                />
              </Link>
            )}

            <Link
              href={`/produto/${product.slug}`}
              className="relative z-10 block group"
              aria-label={`Ver ${product.name}`}
            >
              <div className="float relative">
                <ProductImage
                  src={product.image}
                  alt={product.name}
                  name={product.name}
                  className="aspect-[4/5] w-full rounded-[3rem] shadow-pop ring-8 ring-white"
                  sizes="(min-width: 1024px) 34vw, 80vw"
                  priority
                />
                <DiscountSticker
                  priceCents={product.priceCents}
                  compareAtPriceCents={product.compareAtPriceCents}
                  className="absolute -left-4 top-8 scale-150 origin-top-left"
                />
                <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-5 rounded-3xl bg-white/90 backdrop-blur p-3 sm:p-4 flex items-center justify-between gap-2 sm:gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-sm leading-tight line-clamp-2">{product.name}</p>
                    <p className="text-xs text-ink-soft">{product.volume}</p>
                  </div>
                  <p className="font-display font-extrabold text-lg sm:text-2xl text-pink-deep shrink-0">
                    {formatBRL(product.priceCents)}
                  </p>
                </div>
              </div>
            </Link>

            {front && (
              <Link
                href={`/produto/${front.slug}`}
                aria-label={`Ver ${front.name}`}
                className="hero-satellite hero-satellite--front absolute -right-1 bottom-36 sm:-right-2 sm:bottom-28 w-24 sm:w-44 z-20 rotate-[7deg] transition-transform hover:rotate-[3deg] hover:scale-105"
              >
                <ProductImage
                  src={front.image}
                  alt={front.name}
                  name={front.name}
                  className="aspect-[4/5] w-full rounded-[1.75rem] shadow-pop ring-4 ring-white"
                  sizes="(min-width: 640px) 176px, 128px"
                />
              </Link>
            )}
          </div>
        )}
      </div>

      <div aria-hidden className="absolute -right-32 -top-32 size-[28rem] rounded-full bg-pink-soft blur-3xl opacity-70" />
      <div aria-hidden className="absolute -left-40 bottom-0 size-[22rem] rounded-full bg-sand blur-3xl opacity-80" />
    </section>
  );
}
