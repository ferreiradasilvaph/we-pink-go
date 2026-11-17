import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCategories, getCategoryBySlug } from "@pinkgo/shared/catalog";
import { CategoryClient } from "@/components/catalog/CategoryClient";

export const dynamicParams = false;

export function generateStaticParams() {
  return getCategories().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata(props: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const category = getCategoryBySlug(slug);
  return { title: category?.name ?? "Categoria", description: category?.description ?? undefined };
}

export default async function CategoryPage(props: PageProps<"/categoria/[slug]">) {
  const { slug } = await props.params;
  const category = getCategoryBySlug(slug);
  if (!category) notFound();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <div className="mb-8 max-w-2xl">
        <h1 className="font-display font-extrabold text-5xl sm:text-6xl leading-none">{category.name}</h1>
        <p className="mt-3 text-lg text-pink-deep font-semibold">{category.tagline}</p>
        <p className="mt-2 text-ink-soft leading-relaxed">{category.description}</p>
      </div>
      <Suspense fallback={<p className="text-ink-soft">Carregando produtos...</p>}>
        <CategoryClient slug={slug} />
      </Suspense>
    </div>
  );
}
