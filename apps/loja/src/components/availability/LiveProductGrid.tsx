"use client";

import type { CatalogProduct } from "@pinkgo/shared/catalog";
import { ProductGrid } from "@pinkgo/shared/ui/components/product/ProductGrid";
import { applyAvailability, useAvailability } from "./useAvailability";

/** Grade de produtos do catálogo estático com estoque/preço conferidos na loja. */
export function LiveProductGrid({ products, priorityCount }: { products: CatalogProduct[]; priorityCount?: number }) {
  const av = useAvailability(products.map((p) => p.slug));
  return <ProductGrid products={applyAvailability(products, av)} priorityCount={priorityCount} />;
}
