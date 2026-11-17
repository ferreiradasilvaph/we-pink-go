"use client";

import type { CatalogProduct } from "@pinkgo/shared/catalog";
import { PriceTag } from "@pinkgo/shared/ui/components/product/PriceTag";
import { ProductPurchase } from "@pinkgo/shared/ui/components/product/ProductPurchase";
import { applyAvailability, useAvailability } from "./useAvailability";

/** Preço e botão de compra da página de produto, com estoque/preço reais vindos da loja. */
export function LiveProductPurchase({ product }: { product: CatalogProduct }) {
  const av = useAvailability([product.slug]);
  const [live] = applyAvailability([product], av);

  return (
    <>
      <PriceTag priceCents={live.priceCents} compareAtPriceCents={live.compareAtPriceCents} size="lg" />
      <ProductPurchase
        product={{
          productId: live.id,
          slug: live.slug,
          name: live.name,
          volume: live.volume,
          image: live.image,
          priceCents: live.priceCents,
          compareAtPriceCents: live.compareAtPriceCents,
        }}
        soldOut={live.stock <= 0}
      />
    </>
  );
}
