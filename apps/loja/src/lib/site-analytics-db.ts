import { prisma } from "./prisma";

// Consultas do painel /admin/visitas. Os dias são contados no horário de Brasília (UTC-3).

const n = (v: unknown) => Number(v ?? 0);

export type VisitTotals = {
  pageViews: number;
  visitors: number;
  sessions: number;
  avgDurationMs: number | null;
  productViews: number;
  productViewSessions: number;
  addToCart: number;
  addToCartSessions: number;
  checkouts: number;
  checkoutSessions: number;
};

export type VisitDay = { day: string; views: number; visitors: number };
export type VisitPage = { path: string; views: number; visitors: number; avgDurationMs: number | null };
export type VisitProduct = { productId: string; name: string; views: number; visitors: number; addToCart: number; sold: number };
export type VisitSource = { source: string; sessions: number };

export async function loadVisitMetrics(start: Date, checkoutMode: string) {
  const [byType, days, pages, products, sources, sold, paidOrders] = await Promise.all([
    prisma.$queryRaw<{ type: string; n: bigint; v: bigint; s: bigint; d: number | null }[]>`
      SELECT "type", COUNT(*) n, COUNT(DISTINCT "visitorId") v, COUNT(DISTINCT "sessionId") s, AVG("durationMs")::float8 d
      FROM "SiteEvent" WHERE "createdAt" >= ${start} GROUP BY "type"`,
    prisma.$queryRaw<{ day: string; views: bigint; visitors: bigint }[]>`
      SELECT TO_CHAR("createdAt" - INTERVAL '3 hours', 'YYYY-MM-DD') "day", COUNT(*) views, COUNT(DISTINCT "visitorId") visitors
      FROM "SiteEvent" WHERE "createdAt" >= ${start} AND "type" = 'PageView' GROUP BY 1`,
    prisma.$queryRaw<{ path: string; views: bigint; visitors: bigint; d: number | null }[]>`
      SELECT "path", COUNT(*) views, COUNT(DISTINCT "visitorId") visitors, AVG("durationMs")::float8 d
      FROM "SiteEvent" WHERE "createdAt" >= ${start} AND "type" = 'PageView'
      GROUP BY "path" ORDER BY views DESC, "path" LIMIT 12`,
    prisma.$queryRaw<{ productId: string; name: string | null; views: bigint; visitors: bigint; cart: bigint }[]>`
      SELECT "productId", MAX("productName") "name",
        COUNT(*) FILTER (WHERE "type" = 'ViewContent') views,
        COUNT(DISTINCT "visitorId") FILTER (WHERE "type" = 'ViewContent') visitors,
        COUNT(*) FILTER (WHERE "type" = 'AddToCart') cart
      FROM "SiteEvent"
      WHERE "createdAt" >= ${start} AND "productId" IS NOT NULL AND "type" IN ('ViewContent', 'AddToCart')
      GROUP BY "productId" ORDER BY views DESC, cart DESC LIMIT 12`,
    prisma.$queryRaw<{ source: string; sessions: bigint }[]>`
      SELECT source, COUNT(*) sessions FROM (
        SELECT "sessionId", COALESCE(MAX("referrer"), '') source
        FROM "SiteEvent" WHERE "createdAt" >= ${start} AND "type" = 'PageView' GROUP BY "sessionId"
      ) t GROUP BY source ORDER BY sessions DESC LIMIT 8`,
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: { order: { status: "PAID", paidAt: { gte: start }, checkoutMode } },
      _sum: { quantity: true },
    }),
    prisma.order.count({ where: { status: "PAID", paidAt: { gte: start }, checkoutMode } }),
  ]);

  const type = (t: string) => byType.find((r) => r.type === t);
  const pv = type("PageView");
  const totals: VisitTotals = {
    pageViews: n(pv?.n),
    visitors: n(pv?.v),
    sessions: n(pv?.s),
    avgDurationMs: pv?.d ?? null,
    productViews: n(type("ViewContent")?.n),
    productViewSessions: n(type("ViewContent")?.s),
    addToCart: n(type("AddToCart")?.n),
    addToCartSessions: n(type("AddToCart")?.s),
    checkouts: n(type("InitiateCheckout")?.n),
    checkoutSessions: n(type("InitiateCheckout")?.s),
  };
  const soldBy = new Map(sold.map((s) => [s.productId, s._sum.quantity ?? 0]));

  return {
    totals,
    paidOrders,
    days: days.map((d): VisitDay => ({ day: d.day, views: n(d.views), visitors: n(d.visitors) })),
    pages: pages.map((p): VisitPage => ({ path: p.path, views: n(p.views), visitors: n(p.visitors), avgDurationMs: p.d })),
    products: products.map((p): VisitProduct => ({
      productId: p.productId,
      name: p.name ?? p.productId,
      views: n(p.views),
      visitors: n(p.visitors),
      addToCart: n(p.cart),
      sold: soldBy.get(p.productId) ?? 0,
    })),
    sources: sources.map((s): VisitSource => ({ source: s.source, sessions: n(s.sessions) })),
  };
}
