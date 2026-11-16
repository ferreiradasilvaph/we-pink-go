import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULTS, NEUTRAL_DATE, processImage } from "../process-images";

let dir: string;
let input: string;

// Foto sintética: canvas branco 600x400 com um "produto" rosa 150x300 fora do centro,
// carregando EXIF de câmera que não pode sobreviver ao processamento.
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "pinkgo-img-"));
  input = path.join(dir, "foto.jpg");
  const product = await sharp({
    create: { width: 150, height: 300, channels: 3, background: "#ff5fa2" },
  })
    .png()
    .toBuffer();
  await sharp({ create: { width: 600, height: 400, channels: 3, background: "#ffffff" } })
    .composite([{ input: product, left: 80, top: 50 }])
    .jpeg({ quality: 95 })
    .withExif({ IFD0: { Make: "CameraCorp", Model: "X-1000", Software: "OriginalSite 2.0" } })
    .toFile(input);
});

afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));

async function nonWhiteBox(file: string) {
  const { data, info } = await sharp(await readFile(file)).raw().toBuffer({ resolveWithObject: true });
  let minx = info.width, maxx = -1, miny = info.height, maxy = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) {
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
      }
    }
  }
  return { minx, maxx, miny, maxy, width: info.width, height: info.height };
}

describe("processImage", () => {
  it("remove a moldura: produto encosta nas bordas do eixo limitante, canvas 4:5", async () => {
    const out = path.join(dir, "sem-moldura.webp");
    const r = await processImage(input, out);
    expect(r.width / r.height).toBeCloseTo(4 / 5, 2);
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(DEFAULTS.minSide);

    const box = await nonWhiteBox(out);
    // produto 1:2 em canvas 4:5 -> altura limita: sem margem em cima/embaixo
    expect(box.miny).toBeLessThanOrEqual(2);
    expect(box.maxy).toBeGreaterThanOrEqual(box.height - 3);
    // centralizado na horizontal
    expect(Math.abs(box.minx - (box.width - 1 - box.maxx))).toBeLessThanOrEqual(2);
  });

  it("respeita --margin quando pedido", async () => {
    const out = path.join(dir, "com-margem.webp");
    await processImage(input, out, { margin: 0.1 });
    const box = await nonWhiteBox(out);
    expect(box.miny).toBeGreaterThan(50);
    expect(box.maxy).toBeLessThan(box.height - 50);
  });

  it("descarta metadados de origem e grava EXIF neutro da loja", async () => {
    const out = path.join(dir, "meta.webp");
    await processImage(input, out);
    const bytes = await readFile(out);
    const text = bytes.toString("latin1");
    expect(text).not.toContain("CameraCorp");
    expect(text).not.toContain("X-1000");
    expect(text).not.toContain("OriginalSite");

    const meta = await sharp(await readFile(out)).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.exif).toBeDefined();
    expect(text).toContain("PinkGo");

    const s = await stat(out);
    expect(s.mtime.getTime()).toBe(NEUTRAL_DATE.getTime());
  });

  it("--no-exif grava o arquivo sem metadado algum", async () => {
    const out = path.join(dir, "limpo.webp");
    await processImage(input, out, { exif: false });
    const meta = await sharp(await readFile(out)).metadata();
    expect(meta.exif).toBeUndefined();
    expect((await readFile(out)).toString("latin1")).not.toContain("PinkGo");
  });
});
