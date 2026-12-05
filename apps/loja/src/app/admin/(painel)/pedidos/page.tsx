import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-auth";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";
import type { PaymentStatus } from "@/lib/dotfy";
import {
  postsaleResendAction,
  postsaleRetryAction,
  postsaleTestAction,
} from "@/app/actions/admin";
import { getPostsaleConfig, type OutboundStatus } from "@/lib/postsale";
import { OUTBOUND_STATUS_LABEL } from "@/lib/postsale-dispatch";
import { getMetaCapiConfig } from "@/lib/meta-capi";
import { emailResendAction, emailTestAction } from "@/app/actions/admin";
import { getEmailProvider } from "@/lib/email/provider";
import { EMAIL_STATUS_LABEL, EMAIL_TYPE_LABEL } from "@/lib/email/labels";

export const metadata: Metadata = { title: "Admin · Pedidos e pagamentos" };

const TONE: Record<string, string> = {
  PAID: "bg-mint",
  AWAITING_PAYMENT: "bg-sand",
  PENDING: "bg-sand",
  FAILED: "bg-blush text-pink-deep",
  CANCELED: "bg-blush text-pink-deep",
  REFUNDED: "bg-blush text-pink-deep",
};

const OUTBOUND_TONE: Record<string, string> = {
  SENT: "bg-mint",
  PENDING: "bg-sand",
  FAILED: "bg-blush text-pink-deep",
  DEAD: "bg-blush text-pink-deep",
};

export default async function AdminOrdersPage(props: PageProps<"/admin/pedidos">) {
  await requireAdminPage();
  const sp = await props.searchParams;

  const [orders, payments, webhooks, outbound, totals, emails] = await Promise.all([
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, include: { items: true, payments: true }, take: 100 }),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { order: true } }),
    prisma.webhookEvent.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.outboundWebhook.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { order: true } }),
    prisma.order.aggregate({ where: { status: "PAID" }, _sum: { totalCents: true }, _count: true }),
    prisma.emailDelivery.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { order: true } }),
  ]);
  const emailProvider = getEmailProvider();
  const emailMessage = typeof sp.email === "string" ? sp.email : null;
  const postsale = getPostsaleConfig();
  const metaCapi = Boolean(getMetaCapiConfig());
  const postsaleMessage = typeof sp.postsale === "string" ? sp.postsale : null;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Pedidos e pagamentos</h1>
        <div className="flex gap-3 items-center">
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
                <th>Número</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Status</th><th>Modo</th><th>Criado</th><th>Entrega</th>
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
                  <td><Link href={`/admin/pedidos/${o.id}`} className="text-xs font-bold text-pink-deep hover:underline whitespace-nowrap">{o.trackingDispatched ? "Enviado" : "Marcar envio"}</Link></td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-ink-soft">Nenhum pedido ainda.</td></tr>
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

      <section id="pos-venda" className="space-y-3 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-2xl">Pós-venda (webhooks enviados)</h2>
            <p className="text-sm text-ink-soft">
              {postsale ? (
                <>Enviando <code className="font-mono text-xs">order.paid</code> para <span className="font-mono text-xs break-all">{postsale.url}</span>{postsale.secret ? " (assinado)" : " (sem assinatura)"}.</>
              ) : (
                <>Desativado: defina <code className="font-mono text-xs">POSTSALE_WEBHOOK_URL</code> nas variáveis de ambiente.</>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <form action={postsaleTestAction}>
              <button disabled={!postsale} className="h-10 px-4 rounded-full border-2 border-ink text-sm font-bold hover:bg-blush disabled:opacity-40">Enviar teste</button>
            </form>
            <form action={postsaleRetryAction}>
              <button disabled={!postsale && !metaCapi} className="h-10 px-4 rounded-full bg-pink text-white text-sm font-bold hover:bg-pink-deep disabled:opacity-40">Reenviar pendentes</button>
            </form>
          </div>
        </div>
        {postsaleMessage && (
          <p className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold">{postsaleMessage}</p>
        )}
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Pedido</th><th>Evento</th><th>Status</th><th>Tentativas</th><th>Resposta</th><th>Erro</th><th>Enviado em</th><th>Criado</th><th></th>
              </tr>
            </thead>
            <tbody>
              {outbound.map((w) => (
                <tr key={w.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td>
                    {w.order ? (
                      <Link href={`/pedido/${w.order.id}?t=${w.order.accessToken}`} className="font-bold hover:text-pink-deep">{w.order.number}</Link>
                    ) : (
                      <span className="text-ink-soft">teste</span>
                    )}
                  </td>
                  <td className="font-mono text-xs">{w.event}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${OUTBOUND_TONE[w.status]}`}>{OUTBOUND_STATUS_LABEL[w.status as OutboundStatus] ?? w.status}</span></td>
                  <td>{w.attempts}</td>
                  <td className="font-mono text-xs">{w.responseStatus ?? "—"}</td>
                  <td className="text-xs text-pink-deep max-w-64 truncate" title={w.lastError ?? ""}>{w.lastError ?? ""}</td>
                  <td className="text-xs text-ink-soft">{w.sentAt ? w.sentAt.toLocaleString("pt-BR") : "—"}</td>
                  <td className="text-xs text-ink-soft">{w.createdAt.toLocaleString("pt-BR")}</td>
                  <td>
                    <form action={postsaleResendAction}>
                      <input type="hidden" name="id" value={w.id} />
                      <button disabled={w.event === "meta.purchase" ? !metaCapi : !postsale} className="h-8 px-3 rounded-full border border-ink text-xs font-bold hover:bg-blush disabled:opacity-40">Reenviar</button>
                    </form>
                  </td>
                </tr>
              ))}
              {outbound.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-ink-soft">Nenhum disparo ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section id="emails" className="space-y-3 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-2xl">E-mails ao cliente</h2>
            <p className="text-sm text-ink-soft">
              {emailProvider?.name === "brevo" ? (
                <>Enviando pela Brevo: confirmação do pedido e aviso de envio.</>
              ) : emailProvider ? (
                <>Provedor simulado: nenhum e-mail real é enviado neste ambiente.</>
              ) : (
                <>Desativado: defina <code className="font-mono text-xs">BREVO_API_KEY</code> e <code className="font-mono text-xs">BREVO_SENDER_EMAIL</code> nas variáveis de ambiente.</>
              )}
            </p>
          </div>
          <form action={emailTestAction} className="flex flex-wrap items-center gap-2">
            <input name="to" type="email" required placeholder="seu-email@exemplo.com" aria-label="E-mail de destino do teste" className="h-10 w-56 rounded-full border border-pink-soft bg-white px-4 text-sm" />
            <select name="type" aria-label="Modelo do teste" className="h-10 rounded-full border border-pink-soft bg-white px-3 text-sm">
              <option value="order_confirmation">Confirmação do pedido</option>
              <option value="tracking_available">Pedido enviado</option>
            </select>
            <button disabled={!emailProvider} className="h-10 px-4 rounded-full border-2 border-ink text-sm font-bold hover:bg-blush disabled:opacity-40">Enviar teste</button>
          </form>
        </div>
        {emailMessage && (
          <p role="status" className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold">{emailMessage}</p>
        )}
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Pedido</th><th>Mensagem</th><th>Status</th><th>Tentativas</th><th>Erro</th><th>Enviado em</th><th></th>
              </tr>
            </thead>
            <tbody>
              {emails.map((d) => (
                <tr key={d.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td><Link href={`/admin/pedidos/${d.orderId}`} className="font-bold hover:text-pink-deep">{d.order.number}</Link></td>
                  <td>{EMAIL_TYPE_LABEL[d.type] ?? d.type}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${d.status === "sent" ? "bg-mint" : d.status === "failed" ? "bg-blush text-pink-deep" : "bg-sand"}`}>{EMAIL_STATUS_LABEL[d.status] ?? d.status}</span></td>
                  <td>{d.attempts}</td>
                  <td className="text-xs text-pink-deep max-w-64 truncate" title={d.lastError ?? ""}>{d.lastError ?? ""}</td>
                  <td className="text-xs text-ink-soft">{d.sentAt ? d.sentAt.toLocaleString("pt-BR") : "—"}</td>
                  <td>
                    {d.status !== "sent" && (
                      <form action={emailResendAction}>
                        <input type="hidden" name="id" value={d.id} />
                        <button disabled={!emailProvider} className="h-8 px-3 rounded-full border border-ink text-xs font-bold hover:bg-blush disabled:opacity-40">Reenviar</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {emails.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-ink-soft">Nenhum e-mail registrado ainda.</td></tr>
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
