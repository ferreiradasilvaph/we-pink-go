/**
 * Gera uma migration SQL da Netlify DB com o catálogo (categorias, produtos e fotos),
 * a partir de prisma/data/catalog.ts e das pastas em public/images.
 *
 * Uso: npx tsx scripts/generate-seed-sql.ts [descricao]
 * Saída: prisma/migrations/<timestamp>_<descricao>/migration.sql (aplicada pelo `prisma migrate deploy`)
 *
 * A Netlify aplica a migration no deploy. O SQL é idempotente (upsert por slug),
 * então rode de novo sempre que mudar o catálogo ou as fotos: um novo arquivo é criado.
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { categories, products } from "../prisma/data/catalog";

const ROOT = process.cwd(); // rode a partir da raiz do projeto
const IMAGES_DIR = path.join(ROOT, "public", "images");
const IMAGE_RE = /\.(webp|png|jpe?g|avif)$/i;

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

const q = (v: string | null | undefined) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const b = (v: boolean) => (v ? "TRUE" : "FALSE");

const lines: string[] = [
  "-- Catálogo PinkGo (gerado por scripts/generate-seed-sql.ts). Idempotente: upsert por slug.",
  "",
];

for (const c of categories) {
  lines.push(
    `INSERT INTO "Category" ("id","slug","name","tagline","description","sortOrder") VALUES (${q(`cat_${c.slug}`)}, ${q(c.slug)}, ${q(c.name)}, ${q(c.tagline)}, ${q(c.description)}, ${c.sortOrder})`,
    `  ON CONFLICT ("slug") DO UPDATE SET "name"=EXCLUDED."name", "tagline"=EXCLUDED."tagline", "description"=EXCLUDED."description", "sortOrder"=EXCLUDED."sortOrder";`,
  );
}
lines.push("");

for (const p of products) {
  const gallery = galleryFor(p.folder);
  if (gallery.length === 0) console.warn(`aviso: nenhuma foto em public/images/${p.folder} (${p.slug})`);
  const image = gallery[0] ?? `/images/${p.folder}/${p.folder}-foto1.webp`;
  lines.push(
    `INSERT INTO "Product" ("id","slug","name","tagline","description","notes","howToUse","volume","priceCents","compareAtPriceCents","image","gallery","badge","gender","featured","stock","active","categoryId","updatedAt")`,
    `  VALUES (${q(`prod_${p.slug}`)}, ${q(p.slug)}, ${q(p.name)}, ${q(p.tagline)}, ${q(p.description)}, ${q(p.notes)}, ${q(p.howToUse)}, ${q(p.volume)}, ${p.priceCents}, ${p.compareAtPriceCents ?? "NULL"}, ${q(image)}, ${q(JSON.stringify(gallery))}, ${q(p.badge)}, ${q(p.gender ?? "feminino")}, ${b(p.featured ?? false)}, ${p.stock ?? 100}, TRUE, ${q(`cat_${p.category}`)}, NOW())`,
    `  ON CONFLICT ("slug") DO UPDATE SET "name"=EXCLUDED."name", "tagline"=EXCLUDED."tagline", "description"=EXCLUDED."description", "notes"=EXCLUDED."notes", "howToUse"=EXCLUDED."howToUse", "volume"=EXCLUDED."volume", "priceCents"=EXCLUDED."priceCents", "compareAtPriceCents"=EXCLUDED."compareAtPriceCents", "image"=EXCLUDED."image", "gallery"=EXCLUDED."gallery", "badge"=EXCLUDED."badge", "gender"=EXCLUDED."gender", "featured"=EXCLUDED."featured", "active"=TRUE, "categoryId"=EXCLUDED."categoryId", "updatedAt"=NOW();`,
  );
}

// Produtos que saíram do catálogo ficam inativos (não apagamos: pedidos podem referenciá-los).
const slugs = products.map((p) => q(p.slug)).join(", ");
lines.push("", `UPDATE "Product" SET "active"=FALSE, "updatedAt"=NOW() WHERE "slug" NOT IN (${slugs});`, "");

const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const desc = (process.argv[2] ?? "seed_catalog").replace(/[^a-z0-9_]/gi, "_");
const dir = path.join(ROOT, "prisma", "migrations", `${stamp}_${desc}`);
mkdirSync(dir, { recursive: true });
const file = path.join(dir, "migration.sql");
writeFileSync(file, lines.join("\n"));
console.log(`${categories.length} categorias, ${products.length} produtos -> ${path.relative(ROOT, file)}`);
