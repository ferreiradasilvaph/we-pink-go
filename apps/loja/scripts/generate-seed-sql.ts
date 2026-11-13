/**
 * Gera uma migration SQL com o catálogo (categorias, produtos e fotos) a partir de
 * @pinkgo/shared/catalog (dados + images.json). Rode antes `npm run images:manifest -w packages/shared`
 * se as fotos mudaram.
 *
 * Uso (dentro de apps/loja): npx tsx scripts/generate-seed-sql.ts [descricao]
 *      npx tsx scripts/generate-seed-sql.ts __dry   -> imprime o SQL no stdout, sem gravar
 * Saída: prisma/migrations/<timestamp>_<descricao>/migration.sql (aplicada pelo `prisma migrate deploy`)
 *
 * O SQL é idempotente (upsert por slug): rode de novo sempre que mudar o catálogo. Os ids são
 * determinísticos (prod_<slug>, cat_<slug>) e iguais aos usados pela vitrine estática.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { IMAGES, categories, products } from "@pinkgo/shared/catalog";

const ROOT = process.cwd(); // rode a partir de apps/loja

function galleryFor(folder: string): string[] {
  return IMAGES[folder] ?? [];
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

if (process.argv[2] === "__dry") {
  process.stdout.write(lines.join("\n"));
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const desc = (process.argv[2] ?? "seed_catalog").replace(/[^a-z0-9_]/gi, "_");
const dir = path.join(ROOT, "prisma", "migrations", `${stamp}_${desc}`);
mkdirSync(dir, { recursive: true });
const file = path.join(dir, "migration.sql");
writeFileSync(file, lines.join("\n"));
console.log(`${categories.length} categorias, ${products.length} produtos -> ${path.relative(ROOT, file)}`);
