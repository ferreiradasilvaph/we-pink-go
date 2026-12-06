// Métricas da loja calculadas a partir dos pedidos. Parte pura (sem banco), coberta por testes.
// Os dias são contados no horário de Brasília (UTC-3, sem horário de verão).

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const METRIC_PERIODS = [
  { key: "7", label: "7 dias", days: 7 },
  { key: "30", label: "30 dias", days: 30 },
  { key: "90", label: "90 dias", days: 90 },
] as const;

export type MetricPeriodKey = (typeof METRIC_PERIODS)[number]["key"];

export function resolvePeriod(raw: unknown) {
  return METRIC_PERIODS.find((p) => p.key === raw) ?? METRIC_PERIODS[1];
}

/** Dia (AAAA-MM-DD) de um instante, no horário de Brasília. */
export function dayKeyBRT(date: Date) {
  return new Date(date.getTime() - BRT_OFFSET_MS).toISOString().slice(0, 10);
}

/** Início (00:00 de Brasília) do primeiro dia de um período de `days` dias que termina hoje. */
export function periodStart(days: number, now = new Date()) {
  const todayStart = new Date(`${dayKeyBRT(now)}T03:00:00.000Z`);
  return new Date(todayStart.getTime() - (days - 1) * DAY_MS);
}

export type MetricOrder = {
  status: string;
  totalCents: number;
  shippingCents: number;
  state: string;
  customerEmail: string;
  createdAt: Date;
  paidAt: Date | null;
  dispatchedAt: Date | null;
  items: { productId: string; name: string; quantity: number; priceCents: number }[];
};

export type DayPoint = { day: string; revenueCents: number; paid: number; created: number };
export type Ranked = { key: string; label: string; quantity: number; revenueCents: number };

export type StoreMetrics = {
  revenueCents: number;
  paidOrders: number;
  createdOrders: number;
  averageTicketCents: number;
  /** Pedidos criados no período que foram pagos ÷ pedidos criados no período (0 a 1), ou null sem pedidos. */
  paymentRate: number | null;
  itemsSold: number;
  shippingCents: number;
  buyers: number;
  awaiting: number;
  canceled: number;
  toShip: number;
  byStatus: { status: string; count: number }[];
  days: DayPoint[];
  topProducts: Ranked[];
  topStates: Ranked[];
};

/**
 * `orders`: pedidos criados OU pagos a partir de `start`.
 * Receita, ticket, itens, produtos e estados contam pedidos PAGOS pela data do pagamento.
 * A taxa de pagamento e a divisão por status contam pedidos pela data de criação.
 */
export function computeMetrics(orders: MetricOrder[], days: number, now = new Date()): StoreMetrics {
  const start = periodStart(days, now);
  const points = new Map<string, DayPoint>();
  for (let i = 0; i < days; i++) {
    const day = dayKeyBRT(new Date(start.getTime() + i * DAY_MS));
    points.set(day, { day, revenueCents: 0, paid: 0, created: 0 });
  }

  const products = new Map<string, Ranked>();
  const states = new Map<string, Ranked>();
  const statusCount = new Map<string, number>();
  const buyers = new Set<string>();
  let revenueCents = 0, paidOrders = 0, createdOrders = 0, createdAndPaid = 0;
  let itemsSold = 0, shippingCents = 0, awaiting = 0, canceled = 0, toShip = 0;

  for (const o of orders) {
    if (o.createdAt >= start) {
      createdOrders++;
      statusCount.set(o.status, (statusCount.get(o.status) ?? 0) + 1);
      if (o.status === "PAID") createdAndPaid++;
      if (o.status === "AWAITING_PAYMENT" || o.status === "PENDING") awaiting++;
      if (o.status === "CANCELED" || o.status === "FAILED") canceled++;
      const p = points.get(dayKeyBRT(o.createdAt));
      if (p) p.created++;
    }

    const paidAt = o.status === "PAID" ? (o.paidAt ?? o.createdAt) : null;
    if (!paidAt || paidAt < start) continue;

    paidOrders++;
    revenueCents += o.totalCents;
    shippingCents += o.shippingCents;
    buyers.add(o.customerEmail.trim().toLowerCase());
    if (!o.dispatchedAt) toShip++;
    const p = points.get(dayKeyBRT(paidAt));
    if (p) {
      p.paid++;
      p.revenueCents += o.totalCents;
    }
    const uf = (o.state || "?").toUpperCase();
    const s = states.get(uf) ?? { key: uf, label: uf, quantity: 0, revenueCents: 0 };
    s.quantity++;
    s.revenueCents += o.totalCents;
    states.set(uf, s);
    for (const item of o.items) {
      itemsSold += item.quantity;
      const r = products.get(item.productId) ?? { key: item.productId, label: item.name, quantity: 0, revenueCents: 0 };
      r.quantity += item.quantity;
      r.revenueCents += item.quantity * item.priceCents;
      products.set(item.productId, r);
    }
  }

  const rank = (m: Map<string, Ranked>) =>
    [...m.values()].sort((a, b) => b.revenueCents - a.revenueCents || b.quantity - a.quantity).slice(0, 8);

  return {
    revenueCents,
    paidOrders,
    createdOrders,
    averageTicketCents: paidOrders ? Math.round(revenueCents / paidOrders) : 0,
    paymentRate: createdOrders ? createdAndPaid / createdOrders : null,
    itemsSold,
    shippingCents,
    buyers: buyers.size,
    awaiting,
    canceled,
    toShip,
    byStatus: [...statusCount.entries()].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count),
    days: [...points.values()],
    topProducts: rank(products),
    topStates: rank(states),
  };
}
