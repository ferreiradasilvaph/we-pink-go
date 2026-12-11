import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { getDotfyMode, type PaymentStatus } from "@/lib/dotfy";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import { computeMetrics, METRIC_PERIODS, periodStart, resolvePeriod, type Ranked } from "@/lib/metrics";
import { loadMetaAdVisits } from "@/lib/site-analytics-db";
import { formatRate } from "@/lib/site-analytics";
import { parseTrackingData } from "@/lib/meta-capi";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";

export const metadata: Metadata = { title: "Métricas" };

const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export default async function AdminMetricsPage(props: PageProps<"/admin/metricas">) {
  await requireAdminPage();
  const sp = await props.searchParams;
  const period = resolvePeriod(sp.periodo);
  const mode = getDotfyMode();
  const start = periodStart(period.days);

  // Só pedidos do modo de pagamento em uso: em produção (live), pedidos do pagamento simulado ficam de fora.
  const [orders, ads] = await Promise.all([
    prisma.order.findMany({
      where: { checkoutMode: mode, OR: [{ createdAt: { gte: start } }, { paidAt: { gte: start } }] },
      select: {
        status: true, totalCents: true, shippingCents: true, state: true, customerEmail: true,
        createdAt: true, paidAt: true, dispatchedAt: true, trackingData: true,
        items: { select: { productId: true, name: true, quantity: true, priceCents: true } },
      },
    }),
    loadMetaAdVisits(start),
  ]);
  const m = computeMetrics(orders, period.days);
  // Pedido vindo de anúncio: o navegador do comprador tinha o cookie de clique da Meta (_fbc) no checkout.
  const am = computeMetrics(orders.filter((o) => !!parseTrackingData(o.trackingData).fbc), period.days);
  const maxRevenue = Math.max(1, ...m.days.map((d) => d.revenueCents));
  const labelEvery = Math.ceil(m.days.length / 10);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Métricas</h1>
          <p className="text-ink-soft text-sm">
            Vendas dos últimos {period.days} dias (horário de Brasília), calculadas a partir dos pedidos
            {mode === "live" ? " reais" : " do pagamento simulado"}.
          </p>
        </div>
        <nav aria-label="Período" className="flex gap-2">
          {METRIC_PERIODS.map((p) => (
            <Link
              key={p.key}
              href={`/admin/metricas?periodo=${p.key}`}
              aria-current={p.key === period.key ? "true" : undefined}
              className={`h-10 px-4 inline-flex items-center rounded-full text-sm font-bold ${
                p.key === period.key ? "bg-pink text-white" : "bg-white hover:bg-blush"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card label="Receita confirmada" value={formatBRL(m.revenueCents)} hint={`${formatBRL(m.shippingCents)} de frete incluído`} />
        <Card label="Pedidos pagos" value={String(m.paidOrders)} hint={`${m.itemsSold} ${m.itemsSold === 1 ? "item vendido" : "itens vendidos"}`} />
        <Card label="Ticket médio" value={formatBRL(m.averageTicketCents)} hint="Receita ÷ pedidos pagos" />
        <Card
          label="Taxa de pagamento"
          value={m.paymentRate === null ? "–" : `${(m.paymentRate * 100).toFixed(1).replace(".", ",")}%`}
          hint={`${m.createdOrders} ${m.createdOrders === 1 ? "pedido criado" : "pedidos criados"} no período`}
        />
        <Card label="Clientes que compraram" value={String(m.buyers)} hint="E-mails distintos com pedido pago" />
        <Card label="Aguardando pagamento" value={String(m.awaiting)} hint="Pix gerado e ainda não pago" />
        <Card label="Cancelados ou recusados" value={String(m.canceled)} hint="Pix expirado ou pagamento recusado" />
        <Card label="Pagos a enviar" value={String(m.toShip)} hint="Pagos, sem envio marcado" href="/admin/pedidos" />
      </div>

      <section className="space-y-3" aria-labelledby="anuncios">
        <div>
          <h2 id="anuncios" className="font-display font-bold text-2xl">Anúncios no Facebook e Instagram</h2>
          <p className="text-sm text-ink-soft">
            Quem chegou à loja por um clique vindo da Meta e o que aconteceu com os pedidos dessas pessoas.
          </p>
        </div>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <Card label="Cliques que chegaram" value={String(ads.clicks)} hint="Páginas abertas por um link do Facebook/Instagram" />
          <Card label="Visitas" value={String(ads.sessions)} hint={ads.visitors === 1 ? "1 visitante" : `${ads.visitors} visitantes diferentes`} />
          <Card label="Viram um produto" value={String(ads.productViewSessions)} hint={`${formatRate(ads.productViewSessions, ads.sessions)} das visitas`} />
          <Card label="Compras em andamento" value={String(ads.checkoutSessions)} hint="Visitas que abriram o checkout" />
          <Card label="Compras finalizadas" value={String(am.paidOrders)} hint={`${formatBRL(am.revenueCents)} em receita`} />
          <Card label="Pendentes" value={String(am.awaiting)} hint="Pix gerado e ainda não pago" />
          <Card label="Pagas a enviar" value={String(am.toShip)} hint="Pagas, sem envio marcado" href="/admin/pedidos" />
          <Card label="Canceladas ou recusadas" value={String(am.canceled)} hint={`${am.createdOrders} ${am.createdOrders === 1 ? "pedido criado" : "pedidos criados"} por anúncio`} />
        </div>
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Campanha</th><th>Cliques</th><th>Visitas</th><th>Abriram o checkout</th>
              </tr>
            </thead>
            <tbody>
              {ads.campaigns.map((c) => (
                <tr key={c.campaign || "-"} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td>{c.campaign || "Sem campanha identificada"}</td>
                  <td>{c.clicks}</td><td>{c.sessions}</td><td>{c.checkoutSessions}</td>
                </tr>
              ))}
              {ads.campaigns.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-ink-soft">Nenhuma visita vinda do Facebook ou Instagram no período.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-ink-soft">
          Os cliques são os que chegaram à loja, contados aqui; o total de cliques e o custo de cada anúncio ficam no
          Gerenciador de Anúncios da Meta. Links de posts comuns do Facebook/Instagram também entram nesta conta. Para
          separar por campanha, coloque <code>utm_campaign</code> nos parâmetros de URL do anúncio. As compras são
          ligadas ao anúncio pelo cookie de clique da Meta, que dura 90 dias.
        </p>
      </section>

      <section className="space-y-3" aria-labelledby="receita-dia">
        <h2 id="receita-dia" className="font-display font-bold text-2xl">Receita por dia</h2>
        <div className="rounded-3xl bg-white p-5">
          {m.paidOrders === 0 ? (
            <p className="py-8 text-center text-sm text-ink-soft">Nenhum pedido pago no período.</p>
          ) : (
            <div role="img" aria-label={`Receita por dia nos últimos ${period.days} dias. A tabela abaixo traz os valores.`}>
              <div className="flex items-end gap-px sm:gap-1 h-44">
                {m.days.map((d) => (
                  <div
                    key={d.day}
                    title={`${shortDay(d.day)}: ${formatBRL(d.revenueCents)} em ${d.paid} ${d.paid === 1 ? "pedido" : "pedidos"}`}
                    className="flex-1 h-full flex items-end"
                  >
                    <div
                      className={`w-full rounded-t ${d.revenueCents ? "bg-pink" : "bg-pink-soft/50"}`}
                      style={{ height: d.revenueCents ? `${Math.max(3, (d.revenueCents / maxRevenue) * 100)}%` : "2px" }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-px sm:gap-1 mt-1 text-[10px] text-ink-soft">
                {m.days.map((d, i) => (
                  <span key={d.day} className="flex-1 text-center overflow-visible whitespace-nowrap">
                    {i % labelEvery === 0 ? shortDay(d.day) : ""}
                  </span>
                ))}
              </div>
            </div>
          )}
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-bold text-pink-deep">Ver valores por dia</summary>
            <div className="overflow-x-auto mt-2">
              <table className="w-full">
                <thead className="text-left text-ink-soft">
                  <tr className="[&>th]:px-3 [&>th]:py-2 border-b border-pink-soft">
                    <th>Dia</th><th>Pedidos criados</th><th>Pedidos pagos</th><th>Receita</th>
                  </tr>
                </thead>
                <tbody>
                  {[...m.days].reverse().map((d) => (
                    <tr key={d.day} className="[&>td]:px-3 [&>td]:py-2 border-b border-pink-soft/60">
                      <td>{shortDay(d.day)}</td><td>{d.created}</td><td>{d.paid}</td>
                      <td className="font-semibold">{formatBRL(d.revenueCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <RankTable title="Produtos mais vendidos" first="Produto" unit="Unidades" rows={m.topProducts} />
        <RankTable title="Vendas por estado" first="Estado" unit="Pedidos" rows={m.topStates} />
      </div>

      <section className="space-y-3" aria-labelledby="por-status">
        <h2 id="por-status" className="font-display font-bold text-2xl">Pedidos criados, por situação</h2>
        <div className="rounded-3xl bg-white p-5 space-y-2 text-sm">
          {m.byStatus.length === 0 && <p className="py-4 text-center text-ink-soft">Nenhum pedido criado no período.</p>}
          {m.byStatus.map((s) => (
            <div key={s.status} className="flex items-center gap-3">
              <span className="w-44 shrink-0">{ORDER_STATUS_LABEL[s.status as PaymentStatus] ?? s.status}</span>
              <div className="flex-1 h-3 rounded-full bg-blush overflow-hidden">
                <div className="h-full bg-pink rounded-full" style={{ width: `${(s.count / m.createdOrders) * 100}%` }} />
              </div>
              <span className="w-10 text-right font-bold">{s.count}</span>
            </div>
          ))}
        </div>
      </section>

      <p className="text-xs text-ink-soft">
        A receita conta o valor total do pedido, na data em que o pagamento foi confirmado. Acessos, tempo na página
        e produtos mais vistos estão em <Link href="/admin/visitas" className="font-bold text-pink-deep hover:underline">Visitas</Link>.
      </p>
    </div>
  );
}

function Card({ label, value, hint, href }: { label: string; value: string; hint: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-bold text-ink-soft">{label}</p>
      <p className="font-display font-extrabold text-2xl sm:text-3xl mt-1">{value}</p>
      <p className="text-xs text-ink-soft mt-1">{hint}</p>
    </>
  );
  return href ? (
    <Link href={href} className="rounded-3xl bg-white p-5 hover:bg-blush">{body}</Link>
  ) : (
    <div className="rounded-3xl bg-white p-5">{body}</div>
  );
}

function RankTable({ title, first, unit, rows }: { title: string; first: string; unit: string; rows: Ranked[] }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display font-bold text-2xl">{title}</h2>
      <div className="overflow-x-auto rounded-3xl bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-ink-soft">
            <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
              <th>{first}</th><th>{unit}</th><th>Receita</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                <td>{r.label}</td><td>{r.quantity}</td><td className="font-semibold">{formatBRL(r.revenueCents)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={3} className="px-4 py-8 text-center text-ink-soft">Sem vendas no período.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
