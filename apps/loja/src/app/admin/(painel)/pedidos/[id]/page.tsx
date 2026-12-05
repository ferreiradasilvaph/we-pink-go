import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import type { PaymentStatus } from "@/lib/dotfy";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";
import { emailResendAction, saveTrackingAction } from "@/app/actions/admin";
import { EMAIL_STATUS_LABEL, EMAIL_TYPE_LABEL } from "@/lib/email/labels";
import { isSuperfreteUrl, isTrackingReady } from "@/lib/email/tracking";

export const metadata: Metadata = { title: "Pedido" };

const INPUT = "mt-1 w-full h-11 rounded-2xl border border-pink-soft bg-rosewater px-4 font-normal focus:border-pink";

/** Detalhe do pedido no painel: rastreio da entrega e e-mails enviados ao cliente. */
export default async function AdminOrderPage(props: PageProps<"/admin/pedidos/[id]">) {
  await requireAdminPage();
  const [{ id }, sp] = await Promise.all([props.params, props.searchParams]);
  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: true, emailDeliveries: { orderBy: { createdAt: "asc" } } },
  });
  if (!order) notFound();
  const message = typeof sp.msg === "string" ? sp.msg : null;
  const ready = isTrackingReady(order);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/pedidos" className="text-sm font-bold text-pink-deep hover:underline">← Pedidos</Link>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl mt-2">Pedido {order.number}</h1>
        <p className="text-sm text-ink-soft">
          {order.customerName} · {order.customerEmail} · {ORDER_STATUS_LABEL[order.status as PaymentStatus] ?? order.status} ·{" "}
          {formatBRL(order.totalCents)} · {order.createdAt.toLocaleString("pt-BR")}
        </p>
        {order.deliveryCode && (
          <p className="text-sm mt-1">Código de entrega informado ao cliente: <strong className="font-mono">{order.deliveryCode}</strong></p>
        )}
      </div>

      {message && <p role="status" className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold">{message}</p>}

      <section className="bg-white rounded-3xl p-6 space-y-3">
        <h2 className="font-display font-bold text-2xl">Itens</h2>
        <ul className="text-sm divide-y divide-pink-soft/60">
          {order.items.map((i) => (
            <li key={i.id} className="py-2 flex justify-between gap-4">
              <span>{i.name} <span className="text-ink-soft">({i.volume}) · {i.quantity} × {formatBRL(i.priceCents)}</span></span>
              <span className="font-semibold">{formatBRL(i.priceCents * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-ink-soft">
          {order.street}, {order.streetNumber}{order.complement ? `, ${order.complement}` : ""} · {order.district} · {order.city}/{order.state} · CEP {order.zip}
        </p>
      </section>

      <section className="bg-white rounded-3xl p-6 space-y-4">
        <div>
          <h2 className="font-display font-bold text-2xl">Entrega</h2>
          <p className="text-sm text-ink-soft">
            Quando o pedido sair com a transportadora, marque <strong>Pedido enviado</strong> e salve: o cliente recebe um e-mail
            avisando do envio (uma única vez) e a página do pedido dele passa a mostrar a etapa &quot;Enviado&quot;. Estado atual:{" "}
            <strong>
              {ready
                ? `enviado${order.dispatchedAt ? ` em ${order.dispatchedAt.toLocaleDateString("pt-BR")}` : ""}, cliente pode acompanhar`
                : order.trackingUrl
                  ? "link salvo, aguardando o envio"
                  : "ainda não enviado"}
            </strong>.
          </p>
        </div>
        <form action={saveTrackingAction} className="space-y-4">
          <input type="hidden" name="orderId" value={order.id} />
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="trackingDispatched" defaultChecked={order.trackingDispatched} className="mt-1 size-4" />
            <span>
              <strong>Pedido enviado.</strong>
              <span className="block text-ink-soft">O pacote já saiu com a transportadora. Não precisa de link de rastreio.</span>
            </span>
          </label>
          <details className="text-sm" open={Boolean(order.trackingUrl || order.trackingCarrier || order.trackingCode)}>
            <summary className="cursor-pointer font-semibold">Link de rastreio (opcional)</summary>
            <div className="space-y-4 pt-3">
              <label className="block text-sm font-semibold">
                URL de rastreio
                <input name="trackingUrl" type="url" defaultValue={order.trackingUrl ?? ""} placeholder="https://..." className={INPUT} />
              </label>
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block text-sm font-semibold">
                  Transportadora
                  <input name="trackingCarrier" defaultValue={order.trackingCarrier ?? ""} className={INPUT} />
                </label>
                <label className="block text-sm font-semibold">
                  Código de rastreio da transportadora
                  <input name="trackingCode" defaultValue={order.trackingCode ?? ""} className={INPUT} />
                </label>
              </div>
              <p className="text-ink-soft">
                Só preencha se a entrega tiver rastreio online. Link da SuperFrete: o código gerado com a etiqueta é provisório;
                o cliente só é avisado depois que você marcar &quot;Pedido enviado&quot;.
              </p>
            </div>
          </details>
          {order.trackingUrl && isSuperfreteUrl(order.trackingUrl) && !order.trackingDispatched && (
            <p className="rounded-2xl bg-sand px-4 py-3 text-sm">
              Link da SuperFrete salvo como provisório. Quando o pacote for postado, atualize o código e marque &quot;Pedido enviado&quot;.
            </p>
          )}
          <button className="h-11 px-6 rounded-full bg-pink text-white text-sm font-bold hover:bg-pink-deep">Salvar entrega</button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="font-display font-bold text-2xl">E-mails deste pedido</h2>
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                <th>Mensagem</th><th>Para</th><th>Status</th><th>Tentativas</th><th>Erro</th><th>Enviado em</th><th></th>
              </tr>
            </thead>
            <tbody>
              {order.emailDeliveries.map((d) => (
                <tr key={d.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                  <td>{EMAIL_TYPE_LABEL[d.type] ?? d.type}</td>
                  <td className="text-xs">{d.toEmail}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${d.status === "sent" ? "bg-mint" : d.status === "failed" ? "bg-blush text-pink-deep" : "bg-sand"}`}>{EMAIL_STATUS_LABEL[d.status] ?? d.status}</span></td>
                  <td>{d.attempts}</td>
                  <td className="text-xs text-pink-deep max-w-64 truncate" title={d.lastError ?? ""}>{d.lastError ?? ""}</td>
                  <td className="text-xs text-ink-soft">{d.sentAt ? d.sentAt.toLocaleString("pt-BR") : "—"}</td>
                  <td>
                    {d.status !== "sent" && (
                      <form action={emailResendAction}>
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="orderId" value={order.id} />
                        <button className="h-8 px-3 rounded-full border border-ink text-xs font-bold hover:bg-blush">Reenviar</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {order.emailDeliveries.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-ink-soft">Nenhum e-mail registrado para este pedido.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
