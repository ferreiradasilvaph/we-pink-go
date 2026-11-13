import { prisma } from "./prisma";
import type { Product, Category } from "@prisma/client";

export type ProductWithCategory = Product & { category: Category };

export type CatalogSort = "relevancia" | "menor-preco" | "maior-preco" | "novidades" | "desconto";

export async function getCategories() {
  return prisma.category.findMany({ orderBy: { sortOrder: "asc" } });
}

export async function getCategoryBySlug(slug: string) {
  return prisma.category.findUnique({ where: { slug } });
}

export async function getFeaturedProducts(limit = 8) {
  return prisma.product.findMany({
    where: { active: true, featured: true },
    include: { category: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
}

export async function getProductsByCategory(slug: string, limit?: number) {
  return prisma.product.findMany({
    where: { active: true, category: { slug } },
    include: { category: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
}

export async function getProductBySlug(slug: string) {
  return prisma.product.findUnique({
    where: { slug },
    include: { category: true },
  });
}

export async function getRelatedProducts(product: ProductWithCategory, limit = 4) {
  return prisma.product.findMany({
    where: { active: true, categoryId: product.categoryId, NOT: { id: product.id } },
    include: { category: true },
    take: limit,
  });
}

export async function searchProducts(opts: {
  q?: string;
  category?: string;
  gender?: string;
  sort?: CatalogSort;
}) {
  const { q, category, gender, sort = "relevancia" } = opts;

  const orderBy =
    sort === "menor-preco"
      ? { priceCents: "asc" as const }
      : sort === "maior-preco"
        ? { priceCents: "desc" as const }
        : sort === "novidades"
          ? { createdAt: "desc" as const }
          : [{ featured: "desc" as const }, { createdAt: "asc" as const }];

  const rows = await prisma.product.findMany({
    where: {
      active: true,
      ...(category ? { category: { slug: category } } : {}),
      ...(gender ? { gender } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { tagline: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
              { notes: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: { category: true },
    orderBy,
  });

  if (sort === "desconto") {
    rows.sort((a, b) => pct(b) - pct(a));
  }
  return rows;
}

function pct(p: Product) {
  if (!p.compareAtPriceCents) return 0;
  return 1 - p.priceCents / p.compareAtPriceCents;
}

export async function getProductsByIds(ids: string[]) {
  return prisma.product.findMany({ where: { id: { in: ids }, active: true } });
}

/** Total de produtos ativos à venda — usado em números reais de vitrine (ex.: hero). */
export async function getActiveProductCount() {
  return prisma.product.count({ where: { active: true } });
}

/** Todos os produtos ativos, na mesma ordem natural das listas por categoria. */
export async function getAllActiveProducts() {
  return prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "asc" },
  });
}
