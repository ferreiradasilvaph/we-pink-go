import { prisma } from "./prisma";
import { isMetaSource } from "./site-analytics";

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

// ----------------------------------------------------------------------------
// Visitas vindas do Facebook/Instagram (seção "Anúncios" em /admin/metricas).
// Uma visita (sessão) conta como vinda da Meta quando alguma página dela foi aberta com ?fbclid= ou
// quando a origem (utm_source ou site de onde veio) é do Facebook/Instagram.
// ----------------------------------------------------------------------------

export type MetaAdVisits = {
  /** Páginas abertas por um clique com fbclid: cada uma é um clique que chegou à loja. */
  clicks: number;
  sessions: number;
  visitors: number;
  productViewSessions: number;
  addToCartSessions: number;
  checkoutSessions: number;
  campaigns: { campaign: string; clicks: number; sessions: number; checkoutSessions: number }[];
};

export async function loadMetaAdVisits(start: Date): Promise<MetaAdVisits> {
  const rows = await prisma.$queryRaw<
    { sessionId: string; visitorId: string; clicks: bigint; refs: string[] | null; campaign: string | null; types: string[] }[]
  >`
    SELECT "sessionId", MIN("visitorId") "visitorId",
      COUNT(*) FILTER (WHERE "fbclid") clicks,
      ARRAY_AGG(DISTINCT "referrer") FILTER (WHERE "referrer" IS NOT NULL) refs,
      MAX("campaign") campaign,
      ARRAY_AGG(DISTINCT "type") types
    FROM "SiteEvent" WHERE "createdAt" >= ${start} GROUP BY "sessionId"`;

  const visitors = new Set<string>();
  const campaigns = new Map<string, { campaign: string; clicks: number; sessions: number; checkoutSessions: number }>();
  let clicks = 0, sessions = 0, productViewSessions = 0, addToCartSessions = 0, checkoutSessions = 0;

  for (const r of rows) {
    const c = n(r.clicks);
    if (c === 0 && !(r.refs ?? []).some(isMetaSource)) continue;
    sessions++;
    clicks += c;
    visitors.add(r.visitorId);
    const checkout = r.types.includes("InitiateCheckout");
    if (r.types.includes("ViewContent")) productViewSessions++;
    if (r.types.includes("AddToCart")) addToCartSessions++;
    if (checkout) checkoutSessions++;
    const key = r.campaign ?? "";
    const row = campaigns.get(key) ?? { campaign: key, clicks: 0, sessions: 0, checkoutSessions: 0 };
    row.clicks += c;
    row.sessions++;
    if (checkout) row.checkoutSessions++;
    campaigns.set(key, row);
  }

  return {
    clicks,
    sessions,
    visitors: visitors.size,
    productViewSessions,
    addToCartSessions,
    checkoutSessions,
    campaigns: [...campaigns.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 10),
  };
}
