"use client";

import { useSearchParams } from "next/navigation";
import { searchProducts, type CatalogSort } from "@pinkgo/shared/catalog";
import { CatalogToolbar } from "@pinkgo/shared/ui/components/product/CatalogToolbar";
import { LiveProductGrid } from "@/components/availability/LiveProductGrid";

/** Lista de uma categoria com ordenação/gênero lidos da URL no navegador (export estático). */
export function CategoryClient({ slug }: { slug: string }) {
  const sp = useSearchParams();
  const sort = sp.get("sort") ?? undefined;
  const gender = sp.get("gender") ?? undefined;
  const products = searchProducts({ category: slug, sort: sort as CatalogSort | undefined, gender });

  return (
    <>
      <CatalogToolbar basePath={`/categoria/${slug}`} current={{ sort, gender }} count={products.length} />
      <LiveProductGrid products={products} priorityCount={4} />
    </>
  );
}
