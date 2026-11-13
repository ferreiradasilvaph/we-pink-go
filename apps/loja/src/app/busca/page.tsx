import type { Metadata } from "next";
import { ProductGrid } from "@/components/product/ProductGrid";
import { CatalogToolbar } from "@/components/product/CatalogToolbar";
import { SearchForm } from "@/components/layout/SearchForm";
import { searchProducts, type CatalogSort } from "@/lib/catalog";

export const metadata: Metadata = { title: "Busca" };

export default async function SearchPage(props: PageProps<"/busca">) {
  const sp = await props.searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() ?? "";
  const sort = Array.isArray(sp.sort) ? sp.sort[0] : sp.sort;
  const gender = Array.isArray(sp.gender) ? sp.gender[0] : sp.gender;
  const products = q ? await searchProducts({ q, sort: sort as CatalogSort | undefined, gender }) : [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <h1 className="font-display font-extrabold text-4xl sm:text-5xl mb-2">
        {q ? `Resultados para “${q}”` : "Buscar"}
      </h1>
      <div className="max-w-xl mb-8">
        <SearchForm defaultValue={q} />
      </div>
      {q && <CatalogToolbar basePath="/busca" current={{ q, sort, gender }} count={products.length} />}
      {q ? (
        <ProductGrid products={products} />
      ) : (
        <p className="text-ink-soft">Digite o nome de um produto, fragrância ou linha.</p>
      )}
    </div>
  );
}
