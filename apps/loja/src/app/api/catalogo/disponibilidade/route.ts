import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseSlugs, type Availability } from "@/lib/availability";

/**
 * Estoque/preço reais para as páginas estáticas do catálogo.
 * GET /api/catalogo/disponibilidade?slugs=a,b → { a: { active, stock, priceCents }, ... }
 */
export async function GET(req: Request) {
  const slugs = parseSlugs(new URL(req.url).searchParams.get("slugs"));
  if (slugs.length === 0) return NextResponse.json({ error: "Informe ?slugs=a,b" }, { status: 400 });

  const rows = await prisma.product.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true, active: true, stock: true, priceCents: true },
  });
  const body: Availability = {};
  for (const r of rows) body[r.slug] = { active: r.active, stock: r.stock, priceCents: r.priceCents };
  return NextResponse.json(body, {
    headers: { "cache-control": "public, max-age=60, s-maxage=60" },
  });
}
