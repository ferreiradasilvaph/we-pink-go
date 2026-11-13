import { prisma } from "./prisma";
import { toCsv } from "./csv";
import {
  buildCustomerWhere,
  normalizeEmail,
  CUSTOMER_STATUS_LABEL,
  CUSTOMER_SOURCE_LABEL,
  type CustomerListParams,
  type CustomerSource,
  type CustomerStatus,
} from "./customers";

// ----------------------------------------------------------------------------
// Clientes e leads: acesso ao banco. Regras puras em ./customers.ts.
// ----------------------------------------------------------------------------

/** Chamado no checkout: cria ou atualiza o cliente pelo e-mail e devolve o id para ligar ao pedido. */
export async function upsertCustomerFromCheckout(input: { name: string; email: string; cpf: string; phone: string }) {
  const email = normalizeEmail(input.email);
  const data = { name: input.name.trim(), cpf: input.cpf.replace(/\D/g, ""), phone: input.phone };
  return prisma.customer.upsert({
    where: { email },
    create: { email, source: "checkout", ...data },
    update: data,
    select: { id: true },
  });
}

/** Campo "Receba cupons" do rodapé. Sempre bem-sucedido para não revelar quem já está na base. */
export async function subscribeLead(emailRaw: string): Promise<"created" | "existing"> {
  const email = normalizeEmail(emailRaw);
  const existing = await prisma.customer.findUnique({ where: { email }, select: { id: true, newsletter: true } });
  if (existing) {
    if (!existing.newsletter) await prisma.customer.update({ where: { id: existing.id }, data: { newsletter: true } });
    return "existing";
  }
  await prisma.customer.create({ data: { email, source: "newsletter", newsletter: true } });
  return "created";
}

export type CustomerAggregates = {
  ordersCount: number;
  paidCount: number;
  paidTotalCents: number;
  lastOrderAt: Date | null;
};

async function aggregatesFor(ids: string[]): Promise<Map<string, CustomerAggregates>> {
  const map = new Map<string, CustomerAggregates>();
  if (ids.length === 0) return map;
  const [all, paid] = await Promise.all([
    prisma.order.groupBy({
      by: ["customerId"],
      where: { customerId: { in: ids } },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.order.groupBy({
      by: ["customerId"],
      where: { customerId: { in: ids }, status: "PAID" },
      _count: { _all: true },
      _sum: { totalCents: true },
    }),
  ]);
  for (const id of ids) map.set(id, { ordersCount: 0, paidCount: 0, paidTotalCents: 0, lastOrderAt: null });
  for (const g of all) {
    if (!g.customerId) continue;
    const a = map.get(g.customerId)!;
    a.ordersCount = g._count._all;
    a.lastOrderAt = g._max.createdAt;
  }
  for (const g of paid) {
    if (!g.customerId) continue;
    const a = map.get(g.customerId)!;
    a.paidCount = g._count._all;
    a.paidTotalCents = g._sum.totalCents ?? 0;
  }
  return map;
}

export async function listCustomers(params: CustomerListParams) {
  const where = buildCustomerWhere(params);
  const [rows, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.customer.count({ where }),
  ]);
  const agg = await aggregatesFor(rows.map((r) => r.id));
  const items = rows.map((r) => ({ ...r, ...agg.get(r.id)! }));
  return { items, total, pages: Math.max(1, Math.ceil(total / params.pageSize)) };
}

export async function getCustomerDetail(id: string) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      orders: { orderBy: { createdAt: "desc" }, include: { items: true } },
    },
  });
  if (!customer) return null;
  const agg = (await aggregatesFor([id])).get(id)!;
  return { ...customer, ...agg };
}

export async function updateCustomer(id: string, data: { status: CustomerStatus; notes: string }) {
  return prisma.customer.update({
    where: { id },
    data: { status: data.status, notes: data.notes.trim() || null },
    select: { id: true },
  });
}

export async function customerStats() {
  const [total, buyers, leads, vip, blocked] = await Promise.all([
    prisma.customer.count(),
    prisma.customer.count({ where: { orders: { some: { status: "PAID" } } } }),
    prisma.customer.count({ where: { newsletter: true } }),
    prisma.customer.count({ where: { status: "VIP" } }),
    prisma.customer.count({ where: { status: "BLOCKED" } }),
  ]);
  return { total, buyers, leads, vip, blocked };
}

/** CSV completo (sem filtros), para Excel/Planilhas. */
export async function exportCustomersCsv() {
  const rows = await prisma.customer.findMany({ orderBy: { createdAt: "desc" } });
  const agg = await aggregatesFor(rows.map((r) => r.id));
  return toCsv(
    ["nome", "email", "telefone", "cpf", "origem", "cupons", "status", "pedidos", "pedidos_pagos", "total_pago_brl", "ultimo_pedido", "observacoes", "criado_em"],
    rows.map((r) => {
      const a = agg.get(r.id)!;
      return [
        r.name,
        r.email,
        r.phone,
        r.cpf,
        CUSTOMER_SOURCE_LABEL[r.source as CustomerSource] ?? r.source,
        r.newsletter ? "sim" : "não",
        CUSTOMER_STATUS_LABEL[r.status as CustomerStatus] ?? r.status,
        a.ordersCount,
        a.paidCount,
        (a.paidTotalCents / 100).toFixed(2).replace(".", ","),
        a.lastOrderAt,
        r.notes,
        r.createdAt,
      ];
    }),
  );
}
