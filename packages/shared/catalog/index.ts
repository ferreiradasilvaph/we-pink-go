// ----------------------------------------------------------------------------
// Catálogo puro (sem banco): fonte da vitrine estática e do seed/migration da loja.
// Ids determinísticos iguais aos do banco: prod_<slug> / cat_<slug>.
// ----------------------------------------------------------------------------
import { categories as seedCategories, products as allSeedProducts, type SeedCategory, type SeedProduct } from "./data";
import images from "./images.json";

export type { SeedCategory, SeedProduct };
/** Dados brutos do catálogo (para seed/migration da loja). */
export { seedCategories as categories, seedProducts as products };

export type CatalogCategory = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  sortOrder: number;
};

export type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  notes: string | null;
  howToUse: string | null;
  volume: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  image: string;
  gallery: string[];
  badge: string | null;
  gender: "feminino" | "masculino" | "unissex" | "kids";
  featured: boolean;
  stock: number;
  active: true;
  categoryId: string;
  category: CatalogCategory;
};

export type CatalogSort = "relevancia" | "menor-preco" | "maior-preco" | "novidades" | "desconto";

export const IMAGES: Record<string, string[]> = images;

/**
 * Produto sem foto na pasta não entra na loja nem no banco: fica só cadastrado em data.ts até as fotos
 * chegarem e o manifesto (images.json) ser regerado.
 */
/** Só para conferência local: NEXT_PUBLIC_CATALOG_PREVIEW=1 mostra também os produtos sem foto, com imagem provisória. */
const PREVIEW = process.env.NEXT_PUBLIC_CATALOG_PREVIEW === "1";
const PLACEHOLDER_IMAGE = "/images/sem-foto.webp";
const seedProducts = PREVIEW ? allSeedProducts : allSeedProducts.filter((p) => (IMAGES[p.folder] ?? []).length > 0);
/** Produtos cadastrados que ainda aguardam fotos. */
export const productsAwaitingPhotos = allSeedProducts.filter((p) => (IMAGES[p.folder] ?? []).length === 0);

export function productId(slug: string) {
  return `prod_${slug}`;
}
export function categoryId(slug: string) {
  return `cat_${slug}`;
}

const CATEGORIES: CatalogCategory[] = [...seedCategories]
  .sort((a, b) => a.sortOrder - b.sortOrder)
  .map((c) => ({
    id: categoryId(c.slug),
    slug: c.slug,
    name: c.name,
    tagline: c.tagline ?? null,
    description: c.description ?? null,
    sortOrder: c.sortOrder,
  }));
const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));

/** Ordem do array = ordem de inserção no banco (createdAt asc). */
const PRODUCTS: CatalogProduct[] = seedProducts.map((p) => {
  const category = CATEGORY_BY_SLUG.get(p.category);
  if (!category) throw new Error(`Produto ${p.slug} aponta para categoria inexistente: ${p.category}`);
  const gallery = IMAGES[p.folder] ?? [];
  return {
    id: productId(p.slug),
    slug: p.slug,
    name: p.name,
    tagline: p.tagline,
    description: p.description,
    notes: p.notes ?? null,
    howToUse: p.howToUse ?? null,
    volume: p.volume,
    priceCents: p.priceCents,
    compareAtPriceCents: p.compareAtPriceCents ?? null,
    image: gallery[0] ?? PLACEHOLDER_IMAGE,
    gallery: gallery.length > 0 ? gallery : [PLACEHOLDER_IMAGE],
    badge: p.badge ?? null,
    gender: p.gender ?? "feminino",
    featured: p.featured ?? false,
    stock: p.stock ?? 100,
    active: true,
    categoryId: category.id,
    category,
  };
});
const PRODUCT_BY_SLUG = new Map(PRODUCTS.map((p) => [p.slug, p]));

export function getCategories(): CatalogCategory[] {
  return CATEGORIES;
}
export function getCategoryBySlug(slug: string): CatalogCategory | null {
  return CATEGORY_BY_SLUG.get(slug) ?? null;
}
export function getAllActiveProducts(): CatalogProduct[] {
  return PRODUCTS;
}
export function getActiveProductCount(): number {
  return PRODUCTS.length;
}
export function getFeaturedProducts(limit = 8): CatalogProduct[] {
  return PRODUCTS.filter((p) => p.featured).slice(0, limit);
}
export function getProductsByCategory(slug: string, limit?: number): CatalogProduct[] {
  const list = PRODUCTS.filter((p) => p.category.slug === slug);
  return limit == null ? list : list.slice(0, limit);
}
export function getProductBySlug(slug: string): CatalogProduct | null {
  return PRODUCT_BY_SLUG.get(slug) ?? null;
}
export function getRelatedProducts(product: Pick<CatalogProduct, "id" | "categoryId">, limit = 4): CatalogProduct[] {
  return PRODUCTS.filter((p) => p.categoryId === product.categoryId && p.id !== product.id).slice(0, limit);
}

export function discountPercent(p: Pick<CatalogProduct, "priceCents" | "compareAtPriceCents">) {
  if (!p.compareAtPriceCents) return 0;
  return 1 - p.priceCents / p.compareAtPriceCents;
}

function matches(p: CatalogProduct, q: string) {
  const n = q.toLowerCase();
  return [p.name, p.tagline, p.description, p.notes ?? ""].some((f) => f.toLowerCase().includes(n));
}

/** Mesma semântica da antiga consulta Prisma: filtros AND, q em OR nos textos, ordenação por `sort`. */
export function filterProducts(products: CatalogProduct[], q: string | undefined): CatalogProduct[] {
  const term = q?.trim();
  return term ? products.filter((p) => matches(p, term)) : products;
}

export function sortProducts(products: CatalogProduct[], sort: CatalogSort = "relevancia"): CatalogProduct[] {
  const list = [...products];
  switch (sort) {
    case "menor-preco":
      return list.sort((a, b) => a.priceCents - b.priceCents);
    case "maior-preco":
      return list.sort((a, b) => b.priceCents - a.priceCents);
    case "novidades":
      return list.reverse(); // createdAt desc
    case "desconto":
      return list.sort((a, b) => discountPercent(b) - discountPercent(a));
    default:
      return list.sort((a, b) => Number(b.featured) - Number(a.featured)); // estável: mantém ordem do catálogo
  }
}

export function searchProducts(opts: {
  q?: string;
  category?: string;
  gender?: string;
  sort?: CatalogSort;
}): CatalogProduct[] {
  const { q, category, gender, sort = "relevancia" } = opts;
  let list = PRODUCTS;
  if (category) list = list.filter((p) => p.category.slug === category);
  if (gender) list = list.filter((p) => p.gender === gender);
  list = filterProducts(list, q);
  return sortProducts(list, sort);
}
