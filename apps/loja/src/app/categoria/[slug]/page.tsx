import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductGrid } from "@/components/product/ProductGrid";
import { CatalogToolbar } from "@/components/product/CatalogToolbar";
import { getCategoryBySlug, searchProducts, type CatalogSort } from "@/lib/catalog";

export async function generateMetadata(props: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const category = await getCategoryBySlug(slug);
  return { title: category?.name ?? "Categoria", description: category?.description ?? undefined };
}

export default async function CategoryPage(props: PageProps<"/categoria/[slug]">) {
  const [{ slug }, sp] = await Promise.all([props.params, props.searchParams]);
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const sort = Array.isArray(sp.sort) ? sp.sort[0] : sp.sort;
  const gender = Array.isArray(sp.gender) ? sp.gender[0] : sp.gender;
  const products = await searchProducts({ category: slug, sort: sort as CatalogSort | undefined, gender });

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <div className="mb-8 max-w-2xl">
        <h1 className="font-display font-extrabold text-5xl sm:text-6xl leading-none">{category.name}</h1>
        <p className="mt-3 text-lg text-pink-deep font-semibold">{category.tagline}</p>
        <p className="mt-2 text-ink-soft leading-relaxed">{category.description}</p>
      </div>
      <CatalogToolbar basePath={`/categoria/${slug}`} current={{ sort, gender }} count={products.length} />
      <ProductGrid products={products} priorityCount={4} />
    </div>
  );
}
