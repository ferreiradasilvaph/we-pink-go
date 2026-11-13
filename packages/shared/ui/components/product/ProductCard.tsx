import { AppLink as Link } from "../AppLink";
import type { Product } from "../../lib/types";
import { ProductImage } from "./ProductImage";
import { PriceTag, DiscountSticker } from "./PriceTag";
import { AddToCartButton } from "../cart/AddToCartButton";

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const soldOut = product.stock <= 0;
  return (
    <article className="group flex flex-col bg-white rounded-blob overflow-hidden shadow-card">
      <Link href={`/produto/${product.slug}`} className="relative block">
        <ProductImage
          src={product.image}
          alt={product.name}
          name={product.name}
          className="aspect-[4/5] w-full"
          priority={priority}
        />
        <DiscountSticker
          priceCents={product.priceCents}
          compareAtPriceCents={product.compareAtPriceCents}
          className="absolute left-3 top-3"
        />
        {product.badge && (
          <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-ink backdrop-blur">
            {product.badge}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex-1">
          <Link href={`/produto/${product.slug}`} className="font-bold leading-snug hover:text-pink-deep line-clamp-2">
            {product.name}
          </Link>
          <p className="text-xs text-ink-soft mt-1">{product.volume}</p>
        </div>
        <PriceTag priceCents={product.priceCents} compareAtPriceCents={product.compareAtPriceCents} />
        <AddToCartButton
          disabled={soldOut}
          product={{
            productId: product.id,
            slug: product.slug,
            name: product.name,
            volume: product.volume,
            image: product.image,
            priceCents: product.priceCents,
            compareAtPriceCents: product.compareAtPriceCents,
          }}
          className="w-full"
        />
      </div>
    </article>
  );
}
