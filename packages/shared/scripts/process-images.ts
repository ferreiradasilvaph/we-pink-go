/**
 * Prepara as fotos do site (produtos, destaques, galeria: tudo que está em /images).
 *
 * Para cada imagem:
 *   1. remove a moldura: recorta todo o fundo branco que sobra em volta do produto;
 *   2. reenquadra em 4:5 (proporção dos cards, hero e galeria) SEM margem, fundo branco.
 *      O produto encosta nas bordas do eixo limitante; o canvas 4:5 fica porque a UI usa
 *      aspect-[4/5] + object-cover e cortaria a foto sem ele;
 *   3. camufla os metadados: descarta EXIF/XMP/IPTC/ICC/comentários do original, reencoda em
 *      WebP e grava um EXIF neutro da loja (Software, Artist, Copyright, ImageDescription,
 *      DateTime fixa). As datas do arquivo também são zeradas para uma data neutra.
 *
 * Fonte dos pixels: `images-originais/` na raiz do repositório (backup dos originais, fora do
 * git). Se ela não existir, processa `apps/vitrine/public/images` in-place e cria o backup antes.
 *
 * Uso (na raiz):
 *   npm run images:process                      # originais -> apps/vitrine/public/images
 *   npm run images:process -- --dry-run         # só lista o que faria
 *   npm run images:process -- --margin 0.05     # com margem de 5% em volta do produto
 *   npm run images:process -- --no-exif         # arquivo sem metadado algum
 *   npm run images:process -- --src ./fotos --out ./saida --ratio 1:1 --quality 90
 *
 * Depois, se algum nome de arquivo mudou (ex.: .png -> .webp): npm run images:manifest
 */
import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SELF = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(SELF), "..", "..", "..");

const IMAGE_RE = /\.(png|jpe?g|webp|avif|tiff?|gif)$/i;
/** Data fixa e neutra para EXIF e mtime/atime: não entrega quando a foto foi obtida ou editada. */
export const NEUTRAL_DATE = new Date("2024-01-01T12:00:00Z");

export type Options = {
  /** largura:altura do enquadramento final */
  ratio: [number, number];
  /** margem em volta do produto, fração da maior dimensão (0 = sem moldura) */
  margin: number;
  /** tolerância para considerar um pixel "fundo" ao recortar */
  threshold: number;
  background: string;
  format: "webp" | "jpeg" | "png" | "avif";
  quality: number;
  /** garante um lado mínimo (upscale leve, se a foto for pequena) */
  minSide: number;
  /** grava EXIF neutro da loja; false = arquivo sem metadado algum */
  exif: boolean;
  dryRun?: boolean;
};

export const DEFAULTS: Options = {
  ratio: [4, 5],
  margin: 0,
  threshold: 14,
  background: "#ffffff",
  format: "webp",
  quality: 88,
  minSide: 1000,
  exif: true,
};

/** EXIF neutro: identifica a loja, não a origem. Sem câmera/modelo inventados. */
export function neutralExif() {
  const d = NEUTRAL_DATE;
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${d.getUTCFullYear()}:${pad(d.getUTCMonth() + 1)}:${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  return {
    IFD0: {
      Software: "PinkGo Studio 1.0",
      Artist: "PinkGo",
      Copyright: "PinkGo",
      ImageDescription: "Foto de produto PinkGo",
      DateTime: `${date} ${time}`,
    },
  };
}

export type Result = { width: number; height: number; bytes: number };

/**
 * Processa uma imagem: trim da moldura + reenquadramento + reencode com metadados camuflados.
 */
export async function processImage(
  input: string | Buffer,
  output: string,
  options: Partial<Options> = {},
): Promise<Result> {
  const opt: Options = { ...DEFAULTS, ...options };
  const [rw, rh] = opt.ratio;

  // 1) recorta a moldura. A entrada é lida inteira para a memória: nenhum handle fica preso no
  //    arquivo original e ele pode ser sobrescrito (Windows bloqueia rename sobre arquivo aberto).
  const source = Buffer.isBuffer(input) ? input : await fs.readFile(input);
  const trimmed = await sharp(source)
    .flatten({ background: opt.background }) // PNG com alpha vira fundo sólido
    .trim({ background: opt.background, threshold: opt.threshold })
    .toBuffer({ resolveWithObject: true });

  let { width, height } = trimmed.info;
  let base: Buffer = trimmed.data;

  // 2) margem + proporção alvo. O upscale (quando necessário) acontece ANTES, em etapa separada:
  //    dentro de um mesmo pipeline o sharp sempre executa resize antes de extend.
  const target = rw / rh;
  const canvasFor = (w: number, h: number) => {
    const pad = Math.round(Math.max(w, h) * opt.margin);
    let cw = w + pad * 2;
    let ch = h + pad * 2;
    if (cw / ch > target) ch = Math.round(cw / target);
    else cw = Math.round(ch * target);
    return { cw, ch };
  };
  let { cw: canvasW, ch: canvasH } = canvasFor(width, height);

  if (Math.min(canvasW, canvasH) < opt.minSide) {
    // Canvas com o lado menor exatamente em minSide (ex.: 1000x1250) e o produto escalado
    // para caber nele com a margem pedida: todas as fotos saem do mesmo tamanho.
    if (canvasW <= canvasH) {
      canvasW = opt.minSide;
      canvasH = Math.round(opt.minSide / target);
    } else {
      canvasH = opt.minSide;
      canvasW = Math.round(opt.minSide * target);
    }
    const pad = Math.max(width, height) * opt.margin;
    const scale = Math.min(canvasW / (width + 2 * pad), canvasH / (height + 2 * pad));
    width = Math.min(canvasW, Math.round(width * scale));
    height = Math.min(canvasH, Math.round(height * scale));
    base = await sharp(base).resize(width, height, { kernel: "lanczos3" }).toBuffer();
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

  // 3) reencode. Sem withMetadata() o sharp grava o arquivo limpo: nada do EXIF/XMP/ICC original.
  //    withExif() então escreve só o bloco neutro da loja.
  pipeline = pipeline.toFormat(opt.format, { quality: opt.quality, effort: 5 });
  if (opt.exif) pipeline = pipeline.withExif(neutralExif());

  // Grava em arquivo temporário e renomeia: permite sobrescrever o próprio arquivo de entrada.
  await fs.mkdir(path.dirname(output), { recursive: true });
  const tmp = `${output}.${process.pid}.tmp`;
  const info = await pipeline.toFile(tmp);
  await fs.rename(tmp, output);
  await fs.utimes(output, NEUTRAL_DATE, NEUTRAL_DATE);
  return { width: info.width, height: info.height, bytes: info.size };
}

/**
 * Processa todas as imagens de `src` (recursivo). Grava em `out` mantendo a estrutura de pastas
 * e trocando a extensão para o formato escolhido.
 */
export async function processFolder(src: string, out: string, options: Partial<Options> = {}) {
  const opt: Options = { ...DEFAULTS, ...options };
  const files = await walk(src);
  const results: Array<Result & { file: string; before: number }> = [];
  const inPlace = path.resolve(out) === path.resolve(src);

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
    if (inPlace && path.resolve(file) !== path.resolve(target)) await fs.rm(file);
    results.push({ file: rel, ...r, before });
    console.log(`${rel.padEnd(32)} ${r.width}x${r.height}  ${kb(before)} -> ${kb(r.bytes)}`);
  }
  return results;
}

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(p)));
    else if (IMAGE_RE.test(entry.name)) out.push(p);
  }
  return out.sort();
}

const kb = (n: number) => `${(n / 1024).toFixed(0)}KB`;

type Args = Partial<Options> & { src?: string; out?: string; backup: boolean; dryRun: boolean };

function parseArgs(argv: string[]): Args {
  const args: Args = { backup: true, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--src") args.src = next();
    else if (a === "--out") args.out = next();
    else if (a === "--dry-run") args.dryRun = true;
    else if (a === "--no-backup") args.backup = false;
    else if (a === "--no-exif") args.exif = false;
    else if (a === "--ratio") args.ratio = next().split(":").map(Number) as [number, number];
    else if (a === "--margin") args.margin = Number(next());
    else if (a === "--quality") args.quality = Number(next());
    else if (a === "--threshold") args.threshold = Number(next());
    else if (a === "--format") args.format = next() as Options["format"];
    else if (a === "--help" || a === "-h") {
      console.log(readFileSync(SELF, "utf8").split("*/")[0]);
      process.exit(0);
    } else throw new Error(`Argumento desconhecido: ${a} (veja --help)`);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const publicImages = path.join(repoRoot, "apps", "vitrine", "public", "images");
  const backupDir = path.join(repoRoot, "images-originais");

  let src: string;
  let out: string;
  if (args.src) {
    src = path.resolve(args.src);
    out = path.resolve(args.out ?? args.src);
  } else if (args.out) {
    src = existsSync(backupDir) ? backupDir : publicImages;
    out = path.resolve(args.out);
  } else if (existsSync(backupDir)) {
    // Caso padrão: sempre a partir dos originais, para não reencodar lossy em cima de lossy.
    src = backupDir;
    out = publicImages;
  } else {
    src = out = publicImages;
  }
  const inPlace = src === out;

  if (inPlace && args.backup && !args.dryRun) {
    const dest =
      src === publicImages ? backupDir : path.resolve(path.dirname(src), `${path.basename(src)}-originais`);
    if (existsSync(dest)) console.log(`Backup já existe em ${path.relative(process.cwd(), dest)}, mantendo.`);
    else {
      await fs.cp(src, dest, { recursive: true });
      console.log(`Originais copiados para ${path.relative(process.cwd(), dest)}`);
    }
  }

  console.log(`Fonte:   ${path.relative(process.cwd(), src) || "."}`);
  console.log(`Destino: ${path.relative(process.cwd(), out) || "."}\n`);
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
