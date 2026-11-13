import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-auth";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import type { PaymentStatus } from "@/lib/dotfy";
import { customerStats } from "@/lib/customers-db";

export const metadata: Metadata = { title: "Visão geral" };

export default async function AdminHomePage() {
  await requireAdminPage();
  const [paid, awaiting, recent, customers] = await Promise.all([
    prisma.order.aggregate({ where: { status: "PAID" }, _sum: { totalCents: true }, _count: true }),
    prisma.order.count({ where: { status: "AWAITING_PAYMENT" } }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { items: true } }),
    customerStats(),
  ]);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Visão geral</h1>
        <p className="text-ink-soft text-sm">Resumo da loja. Use as seções acima para gerenciar pedidos e clientes.</p>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <Card label="Receita confirmada" value={formatBRL(paid._sum.totalCents ?? 0)} href="/admin/pedidos" />
        <Card label="Pedidos pagos" value={String(paid._count)} href="/admin/pedidos" />
        <Card label="Aguardando pagamento" value={String(awaiting)} href="/admin/pedidos" />
        <Card label="Clientes com compra" value={String(customers.buyers)} href="/admin/clientes" />
        <Card label="Leads (cupons)" value={String(customers.leads)} href="/admin/clientes?source=newsletter" />
      </div>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display font-bold text-2xl">Últimos pedidos</h2>
          <Link href="/admin/pedidos" className="text-sm font-bold text-pink-deep hover:underline">Ver todos</Link>
        </div>
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Número</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Status</th><th>Criado</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td><Link href={`/pedido/${o.id}?t=${o.accessToken}`} className="font-bold hover:text-pink-deep">{o.number}</Link></td>
                  <td>
                    {o.customerId ? (
                      <Link href={`/admin/clientes/${o.customerId}`} className="hover:text-pink-deep">{o.customerName}</Link>
                    ) : o.customerName}
                    <br /><span className="text-xs text-ink-soft">{o.customerEmail}</span>
                  </td>
                  <td>{o.items.reduce((a, i) => a + i.quantity, 0)}</td>
                  <td className="font-semibold">{formatBRL(o.totalCents)}</td>
                  <td className="text-xs font-bold">{ORDER_STATUS_LABEL[o.status as PaymentStatus]}</td>
                  <td className="text-xs text-ink-soft">{o.createdAt.toLocaleString("pt-BR")}</td>
                </tr>
              ))}
              {recent.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-soft">Nenhum pedido ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Card({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="block bg-white rounded-3xl px-5 py-4 hover:shadow-card transition-shadow">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="font-display font-extrabold text-2xl tabular-nums">{value}</p>
    </Link>
  );
}
