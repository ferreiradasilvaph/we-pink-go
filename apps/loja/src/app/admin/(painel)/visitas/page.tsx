import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-auth";
import { getDotfyMode } from "@/lib/dotfy";
import { dayKeyBRT, METRIC_PERIODS, periodStart, resolvePeriod } from "@/lib/metrics";
import { loadVisitMetrics } from "@/lib/site-analytics-db";
import { formatDuration, formatRate } from "@/lib/site-analytics";

export const metadata: Metadata = { title: "Visitas" };

const DAY_MS = 24 * 60 * 60 * 1000;
const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const SOURCE_LABEL: Record<string, string> = { "": "Direto (digitou o endereço ou origem não informada)" };

export default async function AdminVisitsPage(props: PageProps<"/admin/visitas">) {
  await requireAdminPage();
  const sp = await props.searchParams;
  const period = resolvePeriod(sp.periodo);
  const start = periodStart(period.days);
  const { totals: t, paidOrders, days, pages, products, sources } = await loadVisitMetrics(start, getDotfyMode());

  const byDay = new Map(days.map((d) => [d.day, d]));
  const series = Array.from({ length: period.days }, (_, i) => {
    const day = dayKeyBRT(new Date(start.getTime() + i * DAY_MS));
    return byDay.get(day) ?? { day, views: 0, visitors: 0 };
  });
  const maxVisitors = Math.max(1, ...series.map((d) => d.visitors));
  const labelEvery = Math.ceil(series.length / 10);

  const funnel = [
    { label: "Visitas (sessões)", event: "PageView", value: t.sessions },
    { label: "Viram um produto", event: "ViewContent", value: t.productViewSessions },
    { label: "Adicionaram ao carrinho", event: "AddToCart", value: t.addToCartSessions },
    { label: "Iniciaram o checkout", event: "InitiateCheckout", value: t.checkoutSessions },
    { label: "Pedidos pagos", event: "Purchase", value: paidOrders },
  ];
  const maxFunnel = Math.max(1, ...funnel.map((f) => f.value));

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Visitas</h1>
          <p className="text-ink-soft text-sm">
            Acessos dos últimos {period.days} dias (horário de Brasília), medidos pela própria loja com os mesmos eventos
            enviados à Meta.
          </p>
        </div>
        <nav aria-label="Período" className="flex gap-2">
          {METRIC_PERIODS.map((p) => (
            <Link
              key={p.key}
              href={`/admin/visitas?periodo=${p.key}`}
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
        <Card label="Visitantes" value={String(t.visitors)} hint="Navegadores distintos" />
        <Card label="Visitas (sessões)" value={String(t.sessions)} hint="Cada vez que alguém abre a loja" />
        <Card label="Páginas vistas" value={String(t.pageViews)} hint={t.sessions ? `${(t.pageViews / t.sessions).toFixed(1).replace(".", ",")} por visita` : "PageView"} />
        <Card label="Tempo médio na página" value={formatDuration(t.avgDurationMs)} hint="Tempo com a aba visível" />
        <Card label="Visualizações de produto" value={String(t.productViews)} hint="ViewContent" />
        <Card label="Adições ao carrinho" value={String(t.addToCart)} hint="AddToCart" />
        <Card label="Checkouts iniciados" value={String(t.checkouts)} hint="InitiateCheckout" />
        <Card label="Conversão em venda" value={paidOrders > t.sessions ? "–" : formatRate(paidOrders, t.sessions)} hint={`${paidOrders} ${paidOrders === 1 ? "pedido pago" : "pedidos pagos"} ÷ visitas`} />
      </div>

      <section className="space-y-3" aria-labelledby="visitantes-dia">
        <h2 id="visitantes-dia" className="font-display font-bold text-2xl">Visitantes por dia</h2>
        <div className="rounded-3xl bg-white p-5">
          {t.pageViews === 0 ? (
            <p className="py-8 text-center text-sm text-ink-soft">
              Nenhuma visita registrada no período. A contagem começa a partir da publicação desta versão da loja.
            </p>
          ) : (
            <div role="img" aria-label={`Visitantes por dia nos últimos ${period.days} dias. A tabela abaixo traz os valores.`}>
              <div className="flex items-end gap-px sm:gap-1 h-44">
                {series.map((d) => (
                  <div key={d.day} title={`${shortDay(d.day)}: ${d.visitors} visitantes, ${d.views} páginas vistas`} className="flex-1 h-full flex items-end">
                    <div
                      className={`w-full rounded-t ${d.visitors ? "bg-pink" : "bg-pink-soft/50"}`}
                      style={{ height: d.visitors ? `${Math.max(3, (d.visitors / maxVisitors) * 100)}%` : "2px" }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-px sm:gap-1 mt-1 text-[10px] text-ink-soft">
                {series.map((d, i) => (
                  <span key={d.day} className="flex-1 text-center whitespace-nowrap">{i % labelEvery === 0 ? shortDay(d.day) : ""}</span>
                ))}
              </div>
            </div>
          )}
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-bold text-pink-deep">Ver valores por dia</summary>
            <div className="overflow-x-auto mt-2">
              <table className="w-full">
                <thead className="text-left text-ink-soft">
                  <tr className="[&>th]:px-3 [&>th]:py-2 border-b border-pink-soft"><th>Dia</th><th>Visitantes</th><th>Páginas vistas</th></tr>
                </thead>
                <tbody>
                  {[...series].reverse().map((d) => (
                    <tr key={d.day} className="[&>td]:px-3 [&>td]:py-2 border-b border-pink-soft/60">
                      <td>{shortDay(d.day)}</td><td>{d.visitors}</td><td>{d.views}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="funil">
        <h2 id="funil" className="font-display font-bold text-2xl">Caminho até a compra</h2>
        <div className="rounded-3xl bg-white p-5 space-y-3 text-sm">
          {funnel.map((f, i) => (
            <div key={f.event} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1">
              <span className="w-full sm:w-56 shrink-0">
                {f.label} <span className="text-xs text-ink-soft">· {f.event}</span>
              </span>
              <div className="flex-1 min-w-24 h-3 rounded-full bg-blush overflow-hidden">
                <div className="h-full bg-pink rounded-full" style={{ width: `${(f.value / maxFunnel) * 100}%` }} />
              </div>
              <span className="w-12 text-right font-bold">{f.value}</span>
              <span className="w-28 text-right text-xs text-ink-soft">
                {i === 0 ? "" : `${formatRate(f.value, funnel[i - 1].value)} da etapa anterior`}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="produtos-procurados">
        <h2 id="produtos-procurados" className="font-display font-bold text-2xl">Produtos mais procurados</h2>
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Produto</th><th>Visualizações</th><th>Visitantes</th><th>Adições ao carrinho</th><th>Unidades vendidas</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.productId} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td>{p.name}</td><td className="font-semibold">{p.views}</td><td>{p.visitors}</td><td>{p.addToCart}</td><td>{p.sold}</td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-ink-soft">Nenhum produto visto no período.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-display font-bold text-2xl">Páginas mais vistas</h2>
          <div className="overflow-x-auto rounded-3xl bg-white">
            <table className="w-full text-sm">
              <thead className="text-left text-ink-soft">
                <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft"><th>Página</th><th>Vistas</th><th>Visitantes</th><th>Tempo médio</th></tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p.path} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                    <td className="break-all">{p.path === "/" ? "/ (início)" : p.path}</td>
                    <td className="font-semibold">{p.views}</td><td>{p.visitors}</td><td className="whitespace-nowrap">{formatDuration(p.avgDurationMs)}</td>
                  </tr>
                ))}
                {pages.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-ink-soft">Sem visitas no período.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display font-bold text-2xl">De onde vêm as visitas</h2>
          <div className="overflow-x-auto rounded-3xl bg-white">
            <table className="w-full text-sm">
              <thead className="text-left text-ink-soft">
                <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft"><th>Origem</th><th>Visitas</th><th>Parte do total</th></tr>
              </thead>
              <tbody>
                {sources.map((s) => (
                  <tr key={s.source} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                    <td className="break-all">{SOURCE_LABEL[s.source] ?? s.source}</td>
                    <td className="font-semibold">{s.sessions}</td><td>{formatRate(s.sessions, t.sessions)}</td>
                  </tr>
                ))}
                {sources.length === 0 && (
                  <tr><td colSpan={3} className="px-4 py-8 text-center text-ink-soft">Sem visitas no período.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <p className="text-xs text-ink-soft">
        Os números são contados pela loja e podem diferir um pouco dos da Meta, que deixa de receber eventos de quem usa
        bloqueador de anúncios. Não entram o painel, as páginas de pedido nem robôs. A origem vem do <code>utm_source</code> do
        link ou do site de onde a pessoa chegou. Nenhum dado pessoal é guardado aqui: só identificadores aleatórios do navegador.
      </p>
    </div>
  );
}

function Card({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-3xl bg-white p-5">
      <p className="text-xs font-bold text-ink-soft">{label}</p>
      <p className="font-display font-extrabold text-2xl sm:text-3xl mt-1">{value}</p>
      <p className="text-xs text-ink-soft mt-1">{hint}</p>
    </div>
  );
}
