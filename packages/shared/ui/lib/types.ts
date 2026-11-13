/**
 * Tipos estruturais usados pelos componentes compartilhados. Tanto as linhas do Prisma (loja)
 * quanto os objetos do catálogo estático (vitrine) satisfazem estas formas.
 */
export type Category = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  sortOrder: number;
};

export type Product = {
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
  /** JSON (banco) ou lista (catálogo estático). Use parseGallery(). */
  gallery: string | string[];
  badge: string | null;
  gender: string;
  featured: boolean;
  stock: number;
  active: boolean;
  categoryId: string;
};

export type ProductWithCategory = Product & { category: Category };

/** `gallery` é JSON no banco e array no catálogo; cai para a foto principal se vazio/inválido. */
export function parseGallery(gallery: string | string[] | null | undefined, fallback: string): string[] {
  if (Array.isArray(gallery)) return gallery.length ? gallery : [fallback];
  try {
    const arr = JSON.parse(gallery ?? "[]");
    return Array.isArray(arr) && arr.length ? arr.filter((x) => typeof x === "string") : [fallback];
  } catch {
    return [fallback];
  }
}
