import { describe, expect, it } from "vitest";
import { computeMetrics, dayKeyBRT, periodStart, resolvePeriod, type MetricOrder } from "../metrics";

const NOW = new Date("2026-12-05T15:00:00.000Z"); // 12:00 em Brasília

function order(over: Partial<MetricOrder>): MetricOrder {
  return {
    status: "PAID",
    totalCents: 10000,
    shippingCents: 1990,
    state: "SP",
    customerEmail: "a@exemplo.com",
    createdAt: new Date("2026-12-05T13:00:00.000Z"),
    paidAt: new Date("2026-12-05T13:05:00.000Z"),
    dispatchedAt: null,
    items: [{ productId: "p1", name: "Perfume", quantity: 2, priceCents: 4005 }],
    ...over,
  };
}

describe("métricas da loja", () => {
  it("conta os dias no horário de Brasília", () => {
    expect(dayKeyBRT(new Date("2026-12-05T02:30:00.000Z"))).toBe("2026-12-04");
    expect(dayKeyBRT(new Date("2026-12-05T03:00:00.000Z"))).toBe("2026-12-05");
    expect(periodStart(7, NOW).toISOString()).toBe("2026-11-29T03:00:00.000Z");
  });

  it("usa 30 dias quando o período é inválido", () => {
    expect(resolvePeriod("7").days).toBe(7);
    expect(resolvePeriod("abc").days).toBe(30);
    expect(resolvePeriod(undefined).days).toBe(30);
  });

  it("soma receita só de pedidos pagos e calcula ticket e taxa de pagamento", () => {
    const m = computeMetrics(
      [
        order({}),
        order({ totalCents: 20000, customerEmail: "B@exemplo.com", state: "rj", dispatchedAt: NOW }),
        order({ status: "AWAITING_PAYMENT", paidAt: null }),
        order({ status: "CANCELED", paidAt: null }),
      ],
      7,
      NOW,
    );
    expect(m.revenueCents).toBe(30000);
    expect(m.paidOrders).toBe(2);
    expect(m.createdOrders).toBe(4);
    expect(m.averageTicketCents).toBe(15000);
    expect(m.paymentRate).toBe(0.5);
    expect(m.itemsSold).toBe(4);
    expect(m.buyers).toBe(2);
    expect(m.awaiting).toBe(1);
    expect(m.canceled).toBe(1);
    expect(m.toShip).toBe(1);
    expect(m.topStates.map((s) => s.key)).toEqual(["RJ", "SP"]);
    expect(m.topProducts[0]).toMatchObject({ key: "p1", quantity: 4, revenueCents: 16020 });
  });

  it("devolve um ponto por dia, inclusive dias sem venda", () => {
    const m = computeMetrics([order({})], 7, NOW);
    expect(m.days).toHaveLength(7);
    expect(m.days[0].day).toBe("2026-11-29");
    expect(m.days[6]).toEqual({ day: "2026-12-05", revenueCents: 10000, paid: 1, created: 1 });
    expect(m.days[3].revenueCents).toBe(0);
  });

  it("pedido criado antes do período e pago dentro dele entra na receita, não na taxa", () => {
    const m = computeMetrics(
      [order({ createdAt: new Date("2026-11-20T12:00:00.000Z"), paidAt: new Date("2026-12-01T12:00:00.000Z") })],
      7,
      NOW,
    );
    expect(m.paidOrders).toBe(1);
    expect(m.createdOrders).toBe(0);
    expect(m.paymentRate).toBeNull();
  });

  it("pedido pago antes do período fica de fora", () => {
    const old = new Date("2026-11-01T12:00:00.000Z");
    const m = computeMetrics([order({ createdAt: old, paidAt: old })], 7, NOW);
    expect(m.revenueCents).toBe(0);
    expect(m.averageTicketCents).toBe(0);
  });
});
