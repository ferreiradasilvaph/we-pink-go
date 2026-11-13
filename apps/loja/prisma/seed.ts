import { PrismaClient } from "@prisma/client";
import { readdirSync } from "node:fs";
import path from "node:path";
import { categories, products } from "./data/catalog";

const prisma = new PrismaClient();
const IMAGES_DIR = path.join(process.cwd(), "public", "images");
const IMAGE_RE = /\.(webp|png|jpe?g|avif)$/i;

/** Lista as fotos de /public/images/<folder>, em ordem natural (foto1, foto2, ... foto10). */
function galleryFor(folder: string): string[] {
  let files: string[] = [];
  try {
    files = readdirSync(path.join(IMAGES_DIR, folder)).filter((f) => IMAGE_RE.test(f));
  } catch {
    return [];
  }
  const collator = new Intl.Collator(undefined, { numeric: true });
  return files.sort(collator.compare).map((f) => `/images/${folder}/${f}`);
}

async function main() {
  console.log("Seeding categorias...");
  const categoryIds = new Map<string, string>();

  for (const c of categories) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, tagline: c.tagline, description: c.description, sortOrder: c.sortOrder },
      create: c,
    });
    categoryIds.set(c.slug, row.id);
  }

  console.log(`Seeding ${products.length} produtos...`);
  for (const p of products) {
    const categoryId = categoryIds.get(p.category);
    if (!categoryId) throw new Error(`Categoria não encontrada: ${p.category}`);

    const gallery = galleryFor(p.folder);
    if (gallery.length === 0) console.warn(`  aviso: nenhuma foto em public/images/${p.folder} (${p.slug})`);

    const data = {
      name: p.name,
      tagline: p.tagline,
      description: p.description,
      notes: p.notes ?? null,
      howToUse: p.howToUse ?? null,
      volume: p.volume,
      priceCents: p.priceCents,
      compareAtPriceCents: p.compareAtPriceCents ?? null,
      image: gallery[0] ?? `/images/${p.folder}/${p.folder}-foto1.webp`,
      gallery: JSON.stringify(gallery),
      badge: p.badge ?? null,
      gender: p.gender ?? "feminino",
      featured: p.featured ?? false,
      stock: p.stock ?? 100,
      active: true,
      categoryId,
    };

    await prisma.product.upsert({
      where: { slug: p.slug },
      update: data,
      create: { slug: p.slug, ...data },
    });
    console.log(`  ${p.slug}: ${gallery.length} foto(s)`);
  }

  // Produtos que saíram do catálogo: apaga os que nunca foram vendidos, desativa os demais
  // (OrderItem referencia Product, então não dá para apagar os que têm pedido).
  const slugs = products.map((p) => p.slug);
  const removed = await prisma.product.deleteMany({
    where: { slug: { notIn: slugs }, orderItems: { none: {} } },
  });
  const deactivated = await prisma.product.updateMany({
    where: { slug: { notIn: slugs } },
    data: { active: false },
  });
  const emptyCategories = await prisma.category.deleteMany({
    where: { slug: { notIn: categories.map((c) => c.slug) }, products: { none: {} } },
  });
  console.log(
    `Limpeza: ${removed.count} produto(s) removido(s), ${deactivated.count} desativado(s), ${emptyCategories.count} categoria(s) vazia(s) removida(s).`,
  );

  console.log("Seed concluído.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
