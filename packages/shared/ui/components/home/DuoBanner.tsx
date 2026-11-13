import { AppLink as Link } from "../AppLink";
import type { Product } from "../../lib/types";
import { ProductImage } from "../product/ProductImage";
import { formatBRL } from "../../lib/money";

/**
 * Destaque de uma dupla da mesma fragrância (ex.: Clean Bar + Body Cream One Touch Silk).
 * Não é um kit com preço fechado: cada item vai para o carrinho separadamente.
 */
export function DuoBanner({
  title,
  eyebrow,
  text,
  items,
}: {
  title: string;
  eyebrow: string;
  text: string;
  items: (Product | null)[];
}) {
  const products = items.filter((p): p is Product => Boolean(p));
  if (products.length === 0) return null;
  const total = products.reduce((s, p) => s + p.priceCents, 0);
  const compare = products.reduce((s, p) => s + (p.compareAtPriceCents ?? p.priceCents), 0);

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[3rem] bg-gold text-ink grid lg:grid-cols-[0.9fr_1.1fr]">
        <div className="p-8 sm:p-12 flex flex-col justify-center gap-5">
          <p className="font-semibold">{eyebrow}</p>
          <h2 className="font-display font-extrabold text-4xl sm:text-5xl leading-[0.95]">{title}</h2>
          <p className="text-ink/80 max-w-md">{text}</p>
          <p>
            {compare > total && <span className="line-through text-ink/60 mr-2">{formatBRL(compare)}</span>}
            <span className="font-display font-extrabold text-4xl">{formatBRL(total)}</span>
            <span className="ml-2 text-sm text-ink/70">a dupla</span>
          </p>
          <div className="flex flex-wrap gap-3">
            {products.map((p) => (
              <Link
                key={p.id}
                href={`/produto/${p.slug}`}
                className="inline-flex h-12 px-6 items-center rounded-full bg-ink text-white font-extrabold hover:bg-pink-deep"
              >
                {p.name.replace(/ One Touch Silk$/, "")}
              </Link>
            ))}
          </div>
        </div>

        <div className="relative grid grid-cols-2 gap-3 p-6 sm:p-8 items-end">
          {products.map((p, i) => (
            <Link
              key={p.id}
              href={`/produto/${p.slug}`}
              className={`block ${i % 2 === 0 ? "translate-y-4" : "-translate-y-4"}`}
              aria-label={`Ver ${p.name}`}
            >
              <ProductImage
                src={p.image}
                alt={p.name}
                name={p.name}
                className="aspect-[4/5] w-full rounded-[2rem] shadow-pop"
                sizes="(min-width: 1024px) 25vw, 45vw"
              />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
