/**
 * Fotos moram na vitrine (Cloudflare). Em producao a loja referencia por URL absoluta
 * (NEXT_PUBLIC_ASSETS_URL = https://www.we-pink-rosa.com.br); em dev fica relativo (vazio),
 * o que funciona ao navegar pelo Worker local (8787) ou pela vitrine (3004).
 */
const ASSETS_URL = (process.env.NEXT_PUBLIC_ASSETS_URL ?? "").replace(/\/$/, "");

export function absoluteImage(path: string) {
  if (!ASSETS_URL || /^https?:\/\//i.test(path)) return path;
  return `${ASSETS_URL}/${path.replace(/^\//, "")}`;
}
