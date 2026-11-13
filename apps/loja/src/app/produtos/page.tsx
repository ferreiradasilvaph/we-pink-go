import type { Metadata } from "next";
import { ProductGrid } from "@/components/product/ProductGrid";
import { CatalogToolbar } from "@/components/product/CatalogToolbar";
import { getCategories, searchProducts, type CatalogSort } from "@/lib/catalog";

export const metadata: Metadata = { title: "Todos os produtos" };

export default async function ProductsPage(props: PageProps<"/produtos">) {
  const sp = await props.searchParams;
  const current = {
    sort: first(sp.sort),
    category: first(sp.category),
    gender: first(sp.gender),
  };
  const [categories, products] = await Promise.all([
    getCategories(),
    searchProducts({ ...current, sort: current.sort as CatalogSort | undefined }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <h1 className="font-display font-extrabold text-4xl sm:text-5xl mb-6">Todos os produtos</h1>
      <CatalogToolbar basePath="/produtos" categories={categories} current={current} count={products.length} />
      <ProductGrid products={products} priorityCount={4} />
    </div>
  );
}

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}
