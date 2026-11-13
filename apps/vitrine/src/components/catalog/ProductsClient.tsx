"use client";

import { useSearchParams } from "next/navigation";
import { getCategories, searchProducts, type CatalogSort } from "@pinkgo/shared/catalog";
import { CatalogToolbar } from "@pinkgo/shared/ui/components/product/CatalogToolbar";
import { LiveProductGrid } from "@/components/availability/LiveProductGrid";

/** /produtos: filtros e ordenação lidos da URL no navegador (export estático). */
export function ProductsClient() {
  const sp = useSearchParams();
  const current = {
    sort: sp.get("sort") ?? undefined,
    category: sp.get("category") ?? undefined,
    gender: sp.get("gender") ?? undefined,
  };
  const products = searchProducts({ ...current, sort: current.sort as CatalogSort | undefined });

  return (
    <>
      <CatalogToolbar basePath="/produtos" categories={getCategories()} current={current} count={products.length} />
      <LiveProductGrid products={products} priorityCount={4} />
    </>
  );
}
