export const MAX_AVAILABILITY_SLUGS = 50;
const SLUG_RE = /^[a-z0-9-]+$/;

/** `?slugs=a,b,c` → lista única de slugs válidos, no máximo MAX_AVAILABILITY_SLUGS. */
export function parseSlugs(raw: string | null): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const s = part.trim();
    if (!s || !SLUG_RE.test(s) || out.includes(s)) continue;
    out.push(s);
    if (out.length >= MAX_AVAILABILITY_SLUGS) break;
  }
  return out;
}

export type Availability = Record<string, { active: boolean; stock: number; priceCents: number }>;
