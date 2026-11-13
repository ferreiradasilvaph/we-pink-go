import { AppLink as Link } from "../AppLink";
import type { Product } from "../../lib/types";
import { HeroProductShowcase } from "./HeroProductShowcase";
import { formatBRL } from "../../lib/money";

/**
 * Hero: texto à esquerda, e à direita uma esfera grande que sangra para fora do
 * contêiner em telas largas — os produtos se revezam como emblema no centro dela
 * (ver HeroProductShowcase), em vez da composição de frascos sobrepostos usada antes.
 */
export function Hero({
  products,
  productCount,
  categoryCount,
}: {
  products: Product[];
  productCount?: number;
  categoryCount?: number;
}) {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-10 pb-16 sm:pt-16 sm:pb-24 grid gap-10 lg:grid-cols-[1.05fr_1fr] items-center">
        <div className="relative z-10">
          <p className="font-semibold text-pink-deep">Seu único e essencial</p>
          <h1 className="font-display font-extrabold leading-[0.9] text-[clamp(4rem,14vw,10rem)] text-ink">
            mundo
            <br />
            <span className="relative inline-block text-pink">
              rosa
              <svg
                aria-hidden
                viewBox="0 0 10 10"
                preserveAspectRatio="none"
                className="absolute left-0 right-0 -bottom-2 sm:-bottom-3 h-2 sm:h-3 w-full text-gold"
              >
                <path d="M0 5 Q 25 0, 50 5 T 100 5" stroke="currentColor" strokeWidth="1.4" fill="none" vectorEffect="non-scaling-stroke" />
              </svg>
            </span>
          </h1>
          <p className="mt-6 max-w-md text-lg text-ink-soft leading-relaxed">
            Colônias, body splashes, cremes e o shampoo a seco que salva o dia, com{" "}
            <strong className="text-ink font-bold">até 50% off</strong>. Cheiro que entra na sala antes de você.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href="/categoria/body-splash"
              className="inline-flex h-14 items-center px-8 rounded-full bg-pink text-white font-extrabold text-base shadow-pop hover:bg-pink-deep"
            >
              Body splash por {formatBRL(2990)}
            </Link>
            <Link
              href="/categoria/perfumaria"
              className="font-bold text-ink underline-offset-4 hover:underline"
            >
              Ver perfumaria
            </Link>
          </div>

          {(productCount || categoryCount) && (
            <dl className="mt-10 flex flex-wrap gap-x-8 gap-y-4 border-t border-pink-soft pt-6 max-w-md">
              {productCount && (
                <div>
                  <dt className="font-display font-extrabold text-3xl leading-none">{productCount}</dt>
                  <dd className="text-xs text-ink-soft mt-1">
                    produtos
                    <br />
                    em {categoryCount ?? 5} linhas
                  </dd>
                </div>
              )}
              <div>
                <dt className="font-display font-extrabold text-3xl leading-none">50%</dt>
                <dd className="text-xs text-ink-soft mt-1">
                  de desconto
                  <br />
                  em itens selecionados
                </dd>
              </div>
              <div>
                <dt className="font-display font-extrabold text-3xl leading-none">
                  {formatBRL(19900).replace(",00", "")}
                </dt>
                <dd className="text-xs text-ink-soft mt-1">
                  e o frete
                  <br />
                  sai grátis
                </dd>
              </div>
            </dl>
          )}
        </div>

        <HeroProductShowcase products={products} />
      </div>

      <div aria-hidden className="absolute -left-40 bottom-0 size-[22rem] rounded-full bg-sand blur-3xl opacity-70" />
    </section>
  );
}
