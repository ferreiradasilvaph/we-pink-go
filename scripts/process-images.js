#!/usr/bin/env node
/**
 * Prepara as fotos de produto para a loja.
 *
 * Para cada imagem em public/images/<pasta>/:
 *   1. remove a "moldura" (o fundo branco que sobra em volta do produto);
 *   2. reenquadra em 4:5 (proporção usada nos cards e na página do produto),
 *      com uma margem proporcional e fundo branco;
 *   3. reencoda em WebP sem nenhum metadado (EXIF, XMP, IPTC, ICC e comentários
 *      são descartados; o sharp só preserva metadados com withMetadata(),
 *      que não é chamado aqui) e zera as datas do arquivo.
 *
 * Uso:
 *   node scripts/process-images.js                 # in-place, com backup em public/images-originais
 *   node scripts/process-images.js --dry-run       # só mostra o que faria
 *   node scripts/process-images.js --out ./saida   # grava em outra pasta, não toca nos originais
 *   node scripts/process-images.js --ratio 1:1 --margin 0.04 --quality 90 --no-backup
 *
 * Também pode ser importado: import { processImage, processFolder } from "./scripts/process-images.js";
 */
import path from "node:path";
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SELF = fileURLToPath(import.meta.url);

const IMAGE_RE = /\.(png|jpe?g|webp|avif|tiff?)$/i;
// Data fixa e neutra para mtime/atime: não entrega quando a foto foi baixada ou editada.
const NEUTRAL_DATE = new Date("2024-01-01T12:00:00Z");

const DEFAULTS = {
  ratio: [4, 5],       // largura:altura do enquadramento final
  margin: 0.07,        // margem em volta do produto, fração da maior dimensão
  threshold: 14,       // tolerância para considerar um pixel "fundo" ao recortar
  background: "#ffffff",
  format: "webp",
  quality: 88,
  minSide: 1000,       // garante um lado mínimo (upscale leve, se a foto for pequena)
};

/**
 * Processa uma imagem: trim + reenquadramento + reencode sem metadados.
 * Retorna { width, height, bytes } do arquivo gerado.
 */
async function processImage(input, output, options = {}) {
  const opt = { ...DEFAULTS, ...options };
  const [rw, rh] = opt.ratio;

  // 1) recorta a moldura. O sharp usa a cor informada em `background` como referência
  //    e aceita até `threshold` de diferença (sombras suaves e reflexos ficam).
  //    A entrada é lida inteira para a memória: assim nenhum handle fica preso no arquivo
  //    original e ele pode ser sobrescrito (Windows bloqueia rename sobre arquivo aberto).
  const source = Buffer.isBuffer(input) ? input : await fs.readFile(input);
  const trimmed = await sharp(source)
    .flatten({ background: opt.background }) // PNG com alpha vira fundo branco sólido
    .trim({ background: opt.background, threshold: opt.threshold })
    .toBuffer({ resolveWithObject: true });

  let { width, height } = trimmed.info;
  let base = trimmed.data;

  // 2) margem + proporção alvo. O upscale (quando necessário) acontece ANTES, em uma
  //    etapa separada: dentro de um mesmo pipeline o sharp sempre executa resize antes
  //    de extend, o que quebraria o enquadramento.
  const target = rw / rh;
  const canvasFor = (w, h) => {
    const pad = Math.round(Math.max(w, h) * opt.margin);
    let cw = w + pad * 2;
    let ch = h + pad * 2;
    if (cw / ch > target) ch = Math.round(cw / target);
    else cw = Math.round(ch * target);
    return { cw, ch };
  };
  let { cw: canvasW, ch: canvasH } = canvasFor(width, height);

  if (Math.min(canvasW, canvasH) < opt.minSide) {
    const scale = opt.minSide / Math.min(canvasW, canvasH);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
    base = await sharp(base).resize(width, height, { kernel: "lanczos3" }).toBuffer();
    ({ cw: canvasW, ch: canvasH } = canvasFor(width, height));
  }

  const left = Math.floor((canvasW - width) / 2);
  const top = Math.floor((canvasH - height) / 2);

  let pipeline = sharp(base).extend({
    top,
    bottom: canvasH - height - top,
    left,
    right: canvasW - width - left,
    background: opt.background,
  });

  // 3) reencode. Sem withMetadata() o sharp grava o arquivo limpo: nada de EXIF/XMP/ICC.
  pipeline = pipeline.toFormat(opt.format, { quality: opt.quality, effort: 5 });

  // Grava em arquivo temporário e renomeia: permite sobrescrever o próprio arquivo de entrada.
  await fs.mkdir(path.dirname(output), { recursive: true });
  const tmp = `${output}.${process.pid}.tmp`;
  const info = await pipeline.toFile(tmp);
  await fs.rename(tmp, output);
  await fs.utimes(output, NEUTRAL_DATE, NEUTRAL_DATE);
  return { width: info.width, height: info.height, bytes: info.size };
}

/**
 * Processa todas as imagens de `src` (recursivo). Grava em `out` mantendo a estrutura
 * de pastas e trocando a extensão para o formato escolhido.
 */
async function processFolder(src, out, options = {}) {
  const opt = { ...DEFAULTS, ...options };
  const files = await walk(src);
  const results = [];

  for (const file of files) {
    const rel = path.relative(src, file);
    const target = path.join(out, rel.replace(IMAGE_RE, `.${opt.format}`));
    if (opt.dryRun) {
      console.log(`[dry-run] ${rel} -> ${path.relative(process.cwd(), target)}`);
      continue;
    }
    const before = (await fs.stat(file)).size;
    const r = await processImage(file, target, opt);
    // in-place com troca de extensão: remove o original (.png -> .webp)
    if (path.resolve(file) !== path.resolve(target) && path.resolve(out) === path.resolve(src)) {
      await fs.rm(file);
    }
    results.push({ file: rel, ...r, before });
    console.log(`${rel.padEnd(32)} ${r.width}x${r.height}  ${kb(before)} -> ${kb(r.bytes)}`);
  }
  return results;
}

async function walk(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(p)));
    else if (IMAGE_RE.test(entry.name)) out.push(p);
  }
  return out.sort();
}

const kb = (n) => `${(n / 1024).toFixed(0)}KB`;

function parseArgs(argv) {
  const args = { src: "public/images", out: null, backup: true, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--src") args.src = next();
    else if (a === "--out") args.out = next();
    else if (a === "--dry-run") args.dryRun = true;
    else if (a === "--no-backup") args.backup = false;
    else if (a === "--ratio") args.ratio = next().split(":").map(Number);
    else if (a === "--margin") args.margin = Number(next());
    else if (a === "--quality") args.quality = Number(next());
    else if (a === "--threshold") args.threshold = Number(next());
    else if (a === "--format") args.format = next();
    else if (a === "--help" || a === "-h") {
      console.log(readFileSync(SELF, "utf8").split("*/")[0]);
      process.exit(0);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const src = path.resolve(args.src);
  const out = path.resolve(args.out ?? args.src);
  const inPlace = src === out;

  if (inPlace && args.backup && !args.dryRun) {
    const backupDir = path.resolve(path.dirname(src), `${path.basename(src)}-originais`);
    try {
      await fs.access(backupDir);
      console.log(`Backup já existe em ${path.relative(process.cwd(), backupDir)}, mantendo.`);
    } catch {
      await fs.cp(src, backupDir, { recursive: true });
      console.log(`Originais copiados para ${path.relative(process.cwd(), backupDir)}`);
    }
  }

  const results = await processFolder(src, out, args);
  if (!args.dryRun) {
    const before = results.reduce((s, r) => s + r.before, 0);
    const after = results.reduce((s, r) => s + r.bytes, 0);
    console.log(`\n${results.length} imagens processadas: ${kb(before)} -> ${kb(after)}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

export { processImage, processFolder, DEFAULTS };
