"use client";

import { useSearchParams } from "next/navigation";
import { searchProducts, type CatalogSort } from "@pinkgo/shared/catalog";
import { CatalogToolbar } from "@pinkgo/shared/ui/components/product/CatalogToolbar";
import { SearchForm } from "@pinkgo/shared/ui/components/layout/SearchForm";
import { LiveProductGrid } from "@/components/availability/LiveProductGrid";

/** /busca: termo, ordenação e gênero lidos da URL no navegador (export estático). */
export function SearchClient() {
  const sp = useSearchParams();
  const q = (sp.get("q") ?? "").trim();
  const sort = sp.get("sort") ?? undefined;
  const gender = sp.get("gender") ?? undefined;
  const products = q ? searchProducts({ q, sort: sort as CatalogSort | undefined, gender }) : [];

  return (
    <>
      <h1 className="font-display font-extrabold text-4xl sm:text-5xl mb-2">
        {q ? `Resultados para “${q}”` : "Buscar"}
      </h1>
      <div className="max-w-xl mb-8">
        <SearchForm defaultValue={q} />
      </div>
      {q && <CatalogToolbar basePath="/busca" current={{ q, sort, gender }} count={products.length} />}
      {q ? (
        products.length > 0 ? (
          <LiveProductGrid products={products} />
        ) : (
          <p className="text-ink-soft">Nenhum produto encontrado para “{q}”. Tente outro nome ou fragrância.</p>
        )
      ) : (
        <p className="text-ink-soft">Digite o nome de um produto, fragrância ou linha.</p>
      )}
    </>
  );
}
