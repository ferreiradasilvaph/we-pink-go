import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import { formatBRL } from "@/lib/money";
import type { PaymentStatus } from "@/lib/dotfy";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { adminLoginAction, adminLogoutAction } from "@/app/actions/admin";

export const metadata: Metadata = { title: "Admin · Pedidos e pagamentos" };

const TONE: Record<string, string> = {
  PAID: "bg-mint",
  AWAITING_PAYMENT: "bg-sand",
  PENDING: "bg-sand",
  FAILED: "bg-blush text-pink-deep",
  CANCELED: "bg-blush text-pink-deep",
  REFUNDED: "bg-blush text-pink-deep",
};

export default async function AdminOrdersPage(props: PageProps<"/admin/pedidos">) {
  const sp = await props.searchParams;

  if (!(await isAdminAuthenticated())) {
    return (
      <div className="mx-auto max-w-sm px-4 py-20 space-y-5">
        <h1 className="font-display font-extrabold text-3xl text-center">Área restrita</h1>
        <form action={adminLoginAction} className="space-y-3">
          <label className="block text-sm font-semibold">
            Token de administração
            <input
              type="password"
              name="token"
              required
              autoComplete="current-password"
              className="mt-1 w-full h-12 rounded-2xl border border-pink-soft bg-white px-4 font-normal"
            />
          </label>
          {sp.erro && <p className="text-sm text-pink-deep font-semibold">Token incorreto.</p>}
          <button className="w-full h-12 rounded-full bg-pink text-white font-bold hover:bg-pink-deep">Entrar</button>
        </form>
        <p className="text-xs text-ink-soft text-center">O token é o valor de ADMIN_TOKEN nas variáveis de ambiente.</p>
      </div>
    );
  }

  const [orders, payments, webhooks, totals] = await Promise.all([
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, include: { items: true, payments: true }, take: 100 }),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { order: true } }),
    prisma.webhookEvent.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.order.aggregate({ where: { status: "PAID" }, _sum: { totalCents: true }, _count: true }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display font-extrabold text-4xl">Pedidos e pagamentos</h1>
        <div className="flex gap-3 items-center">
          <form action={adminLogoutAction}>
            <button className="h-10 px-4 rounded-full border-2 border-ink text-sm font-bold hover:bg-blush">Sair</button>
          </form>
          <Stat label="Pedidos pagos" value={String(totals._count)} />
          <Stat label="Receita confirmada" value={formatBRL(totals._sum.totalCents ?? 0)} />
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="font-display font-bold text-2xl">Pedidos</h2>
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Número</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Status</th><th>Modo</th><th>Criado</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td><Link href={`/pedido/${o.id}?t=${o.accessToken}`} className="font-bold hover:text-pink-deep">{o.number}</Link></td>
                  <td>{o.customerName}<br /><span className="text-xs text-ink-soft">{o.customerEmail}</span></td>
                  <td>{o.items.reduce((a, i) => a + i.quantity, 0)}</td>
                  <td className="font-semibold">{formatBRL(o.totalCents)}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${TONE[o.status]}`}>{ORDER_STATUS_LABEL[o.status as PaymentStatus]}</span></td>
                  <td className="text-xs">{o.checkoutMode}</td>
                  <td className="text-xs text-ink-soft">{o.createdAt.toLocaleString("pt-BR")}</td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-ink-soft">Nenhum pedido ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display font-bold text-2xl">Pagamentos (Dotfy)</h2>
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Transação</th><th>Pedido</th><th>Método</th><th>Valor</th><th>Taxa</th><th>Líquido</th><th>Status</th><th>Pago em</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td className="font-mono text-xs max-w-48 truncate" title={p.externalId}>{p.externalId}</td>
                  <td><Link href={`/pedido/${p.orderId}?t=${p.order.accessToken}`} className="font-bold hover:text-pink-deep">{p.order.number}</Link></td>
                  <td>{p.method ?? "—"}{p.installments && p.installments > 1 ? ` ${p.installments}x` : ""}</td>
                  <td className="font-semibold">{formatBRL(p.amountCents)}</td>
                  <td className="text-ink-soft">{p.feeCents != null ? formatBRL(p.feeCents) : "—"}</td>
                  <td>{p.netCents != null ? formatBRL(p.netCents) : "—"}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${TONE[p.status]}`}>{ORDER_STATUS_LABEL[p.status as PaymentStatus]}</span></td>
                  <td className="text-xs text-ink-soft">{p.paidAt ? p.paidAt.toLocaleString("pt-BR") : "—"}</td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-ink-soft">Nenhum pagamento registrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display font-bold text-2xl">Webhooks recebidos</h2>
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Evento</th><th>Transação</th><th>Assinatura</th><th>Processado</th><th>Erro</th><th>Recebido</th>
              </tr>
            </thead>
            <tbody>
              {webhooks.map((w) => (
                <tr key={w.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td className="font-mono text-xs">{w.eventType}</td>
                  <td className="font-mono text-xs max-w-48 truncate">{w.externalId ?? "—"}</td>
                  <td>{w.signatureValid ? "válida" : <span className="text-pink-deep font-bold">inválida</span>}</td>
                  <td>{w.processedAt ? "sim" : "não"}</td>
                  <td className="text-xs text-pink-deep">{w.error ?? ""}</td>
                  <td className="text-xs text-ink-soft">{w.createdAt.toLocaleString("pt-BR")}</td>
                </tr>
              ))}
              {webhooks.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-soft">Nenhum webhook ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-3xl px-5 py-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="font-display font-extrabold text-2xl">{value}</p>
    </div>
  );
}
