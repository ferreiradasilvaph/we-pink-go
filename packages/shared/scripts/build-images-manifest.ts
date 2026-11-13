/**
 * Gera catalog/images.json: { "<folder>": ["/images/<folder>/<arquivo>", ...] } a partir das
 * pastas de fotos. Fonte: IMAGES_DIR (env) ou apps/vitrine/public/images (fallback apps/loja/public/images).
 * Mesma ordenação numérica usada pelo seed/migration do banco.
 */
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const candidates = [
  process.env.IMAGES_DIR,
  path.join(repoRoot, "apps", "vitrine", "public", "images"),
  path.join(repoRoot, "apps", "loja", "public", "images"),
].filter(Boolean) as string[];
const IMAGES_DIR = candidates.find((c) => existsSync(c));
if (!IMAGES_DIR) throw new Error(`Pasta de imagens não encontrada: ${candidates.join(" | ")}`);

const IMAGE_RE = /\.(webp|png|jpe?g|avif)$/i;
const collator = new Intl.Collator(undefined, { numeric: true });
const manifest: Record<string, string[]> = {};
for (const folder of readdirSync(IMAGES_DIR, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  const files = readdirSync(path.join(IMAGES_DIR, folder.name)).filter((f) => IMAGE_RE.test(f)).sort(collator.compare);
  manifest[folder.name] = files.map((f) => `/images/${folder.name}/${f}`);
}
const out = path.join(here, "..", "catalog", "images.json");
writeFileSync(out, JSON.stringify(manifest, Object.keys(manifest).sort(collator.compare), 2) + "\n");
console.log(`images.json: ${Object.keys(manifest).length} pastas (fonte: ${IMAGES_DIR})`);
