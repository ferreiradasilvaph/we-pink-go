import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, XCircle, RotateCcw } from "lucide-react";
import { getOrderForCustomer, ORDER_STATUS_LABEL, reconcileOrderPayment } from "@/lib/orders";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";
import { ProductImage } from "@pinkgo/shared/ui/components/product/ProductImage";
import { OrderStatusWatcher, ClearCartOnPaid } from "@/components/checkout/OrderStatusWatcher";
import { PixPayment } from "@/components/checkout/PixPayment";
import type { PaymentStatus } from "@/lib/dotfy";
import { isTrackingReady } from "@/lib/email/tracking";
import { DeliveryTracker } from "@/components/checkout/DeliveryTracker";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Seu pedido" };

const STATUS_UI: Record<PaymentStatus, { icon: React.ReactNode; tone: string; text: string }> = {
  PAID: {
    icon: <CheckCircle2 className="size-8" />,
    tone: "bg-mint text-ink",
    text: "Pagamento aprovado! Já estamos separando seus produtos com carinho.",
  },
  AWAITING_PAYMENT: {
    icon: <Clock className="size-8" />,
    tone: "bg-sand text-ink",
    text: "Estamos aguardando a confirmação do pagamento. Esta página atualiza sozinha.",
  },
  PENDING: {
    icon: <Clock className="size-8" />,
    tone: "bg-sand text-ink",
    text: "Pedido criado. Conclua o pagamento para garantir seus produtos.",
  },
  FAILED: {
    icon: <XCircle className="size-8" />,
    tone: "bg-blush text-pink-deep",
    text: "O pagamento não foi aprovado. Você pode tentar novamente com outro método.",
  },
  CANCELED: {
    icon: <XCircle className="size-8" />,
    tone: "bg-blush text-pink-deep",
    text: "Este pedido foi cancelado. Seus itens continuam na loja esperando por você.",
  },
  REFUNDED: {
    icon: <RotateCcw className="size-8" />,
    tone: "bg-blush text-pink-deep",
    text: "O valor deste pedido foi reembolsado.",
  },
};

export default async function OrderPage(props: PageProps<"/pedido/[id]">) {
  const [{ id }, sp] = await Promise.all([props.params, props.searchParams]);
  const token = Array.isArray(sp.t) ? sp.t[0] : sp.t;
  let order = await getOrderForCustomer(id, token);
  if (!order) notFound();
  // Rede de segurança do webhook: confere a cobrança na Dotfy enquanto aguarda pagamento.
  if (await reconcileOrderPayment(order)) order = (await getOrderForCustomer(id, token)) ?? order;

  const status = order.status as PaymentStatus;
  const ui = STATUS_UI[status] ?? STATUS_UI.PENDING;
  const lastPayment = order.payments[0];
  const pix = status === "AWAITING_PAYMENT" ? pixData(lastPayment) : null;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-8">
      {(status === "AWAITING_PAYMENT" || status === "PENDING") && <OrderStatusWatcher />}
      {status === "PAID" && <ClearCartOnPaid />}

      <div className={`rounded-[2.5rem] p-8 sm:p-10 flex gap-5 items-start ${ui.tone}`}>
        <span className="shrink-0 mt-1">{ui.icon}</span>
        <div>
          <p className="text-sm font-semibold opacity-80">Pedido {order.number}</p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-tight">{ORDER_STATUS_LABEL[status]}</h1>
          <p className="mt-2 max-w-lg leading-relaxed">{ui.text}</p>
          {!pix && (status === "AWAITING_PAYMENT" || status === "FAILED" || status === "PENDING") && order.checkoutUrl && (
            <a href={order.checkoutUrl} className="mt-4 inline-flex h-11 px-6 items-center rounded-full bg-ink text-white font-bold hover:bg-pink-deep">
              {status === "FAILED" ? "Tentar pagar novamente" : "Ir para o pagamento"}
            </a>
          )}
        </div>
      </div>

      {pix && <PixPayment brCode={pix.brCode} qrImage={pix.qrImage} />}

      {status !== "CANCELED" && status !== "REFUNDED" && status !== "FAILED" && (
        <DeliveryTracker
          deliveryCode={order.deliveryCode}
          createdAt={order.createdAt}
          paidAt={status === "PAID" ? order.paidAt : null}
          dispatchedAt={isTrackingReady(order) ? (order.dispatchedAt ?? order.updatedAt) : null}
          city={order.city}
          state={order.state}
          trackingUrl={isTrackingReady(order) ? order.trackingUrl : null}
          trackingCarrier={order.trackingCarrier}
          trackingCode={order.trackingCode}
        />
      )}

      <div className="grid gap-6 md:grid-cols-[1fr_320px]">
        <section className="bg-white rounded-blob p-6">
          <h2 className="font-display font-bold text-2xl mb-4">Itens</h2>
          <ul className="divide-y divide-pink-soft">
            {order.items.map((i) => (
              <li key={i.id} className="py-3 flex gap-3 items-center">
                <ProductImage src={i.image} alt={i.name} name={i.name} className="size-16 rounded-2xl shrink-0" sizes="64px" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold leading-tight">{i.name}</p>
                  <p className="text-xs text-ink-soft">{i.volume} · {i.quantity} un.</p>
                </div>
                <p className="font-bold">{formatBRL(i.priceCents * i.quantity)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1 text-sm border-t border-pink-soft pt-4">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatBRL(order.subtotalCents)}</dd></div>
            <div className="flex justify-between"><dt>Frete</dt><dd>{order.shippingCents === 0 ? "Grátis" : formatBRL(order.shippingCents)}</dd></div>
            <div className="flex justify-between font-bold text-base pt-1"><dt>Total</dt><dd>{formatBRL(order.totalCents)}</dd></div>
          </dl>
        </section>

        <div className="space-y-6">
          <section className="bg-white rounded-blob p-6 text-sm">
            <h2 className="font-display font-bold text-xl mb-3">Pagamento</h2>
            {lastPayment ? (
              <dl className="space-y-1">
                <div className="flex justify-between"><dt className="text-ink-soft">Método</dt><dd className="font-semibold">{methodLabel(lastPayment.method)}</dd></div>
                {lastPayment.installments && lastPayment.installments > 1 && (
                  <div className="flex justify-between"><dt className="text-ink-soft">Parcelas</dt><dd>{lastPayment.installments}x</dd></div>
                )}
                {lastPayment.cardBrand && (
                  <div className="flex justify-between"><dt className="text-ink-soft">Cartão</dt><dd>{lastPayment.cardBrand} •••• {lastPayment.cardLast4}</dd></div>
                )}
                <div className="flex justify-between"><dt className="text-ink-soft">Status</dt><dd>{ORDER_STATUS_LABEL[lastPayment.status as PaymentStatus]}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-soft">Transação</dt><dd className="truncate max-w-40" title={lastPayment.externalId}>{lastPayment.externalId}</dd></div>
              </dl>
            ) : (
              <p className="text-ink-soft">Nenhuma tentativa de pagamento registrada ainda.</p>
            )}
          </section>

          <section className="bg-white rounded-blob p-6 text-sm">
            <h2 className="font-display font-bold text-xl mb-3">Entrega</h2>
            <p className="font-semibold">{order.customerName}</p>
            <p className="text-ink-soft">
              {order.street}, {order.streetNumber}
              {order.complement ? ` · ${order.complement}` : ""}
              <br />
              {order.district} · {order.city}/{order.state}
              <br />
              CEP {order.zip.replace(/(\d{5})(\d{3})/, "$1-$2")}
            </p>
          </section>
        </div>
      </div>

      <Link href="/produtos" className="inline-flex h-12 px-8 items-center rounded-full border-2 border-ink font-bold hover:bg-blush">
        Continuar comprando
      </Link>
    </div>
  );
}

/** Copia-e-cola e imagem do QR guardados no pagamento PIX (resposta de criação ou webhook). */
function pixData(payment?: { pixQrCode: string | null; rawPayload: string | null } | null) {
  if (!payment?.pixQrCode) return null;
  let qrImage: string | null = null;
  try {
    const raw = JSON.parse(payment.rawPayload ?? "{}") as Record<string, unknown>;
    const data = (raw.data ?? raw) as Record<string, unknown>;
    const candidate = data.qrCodeImage ?? data.qrCodeUrl;
    if (typeof candidate === "string" && /^(https:\/\/|data:image\/)/.test(candidate)) qrImage = candidate;
  } catch {
    qrImage = null;
  }
  return { brCode: payment.pixQrCode, qrImage };
}

function methodLabel(m?: string | null) {
  if (m === "pix") return "Pix";
  if (m === "credit_card") return "Cartão de crédito";
  if (m === "boleto") return "Boleto";
  return m ?? "—";
}
