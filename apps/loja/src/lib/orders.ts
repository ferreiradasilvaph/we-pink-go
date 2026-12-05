import { randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "./prisma";
import { getShippingCents } from "@pinkgo/shared/ui/lib/money";
import {
  createDotfyCheckout,
  fetchDotfyCharge,
  fromDotfyWebhook,
  getDotfyMode,
  getSiteUrl,
  isChargeEvent,
  type NormalizedWebhookEvent,
  type PaymentStatus,
} from "./dotfy";
import type { CheckoutInput } from "./validation";
import { dispatchOrderPaid } from "./postsale-dispatch";
import { upsertCustomerFromCheckout } from "./customers-db";
import { dispatchMetaPurchase } from "./meta-capi-dispatch";
import type { MetaTrackingData } from "./meta-capi";
import { queueOrderConfirmation } from "./email/dispatch";

export const ORDER_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: "Pedido criado",
  AWAITING_PAYMENT: "Aguardando pagamento",
  PAID: "Pagamento aprovado",
  FAILED: "Pagamento recusado",
  CANCELED: "Cancelado",
  REFUNDED: "Reembolsado",
};

export function generateOrderNumber() {
  const t = Date.now().toString(36).toUpperCase().slice(-5);
  const r = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `PG-${t}${r}`;
}

/**
 * Código de entrega do pedido: PG-ENT- + 9 dígitos sorteados (ex.: PG-ENT-482917365), único por pedido.
 * É emitido pela loja como comprovante de que a entrega será feita; de propósito NÃO imita o formato de
 * código de rastreio dos Correios, para o cliente não tentar rastreá-lo em outro lugar.
 */
export function generateDeliveryCode() {
  return `PG-ENT-${String(randomInt(0, 1_000_000_000)).padStart(9, "0")}`;
}

export async function createOrderWithCheckout(input: CheckoutInput, tracking?: MetaTrackingData) {
  const ids = input.items.map((i) => i.productId);
  const products = await prisma.product.findMany({ where: { id: { in: ids }, active: true } });
  if (products.length !== ids.length) {
    throw new Error("Alguns itens do carrinho não estão mais disponíveis.");
  }

  // Preços sempre recalculados a partir do banco (nunca confiar no cliente).
  const items = input.items.map((i) => {
    const p = products.find((x) => x.id === i.productId)!;
    return {
      productId: p.id,
      name: p.name,
      image: p.image,
      volume: p.volume,
      priceCents: p.priceCents,
      quantity: i.quantity,
      slug: p.slug,
    };
  });

  const subtotalCents = items.reduce((a, i) => a + i.priceCents * i.quantity, 0);
  const shippingCents = getShippingCents(subtotalCents);
  const totalCents = subtotalCents + shippingCents;

  // Cliente (um por e-mail) para o painel /admin/clientes.
  const customer = await upsertCustomerFromCheckout({
    name: input.name,
    email: input.email,
    cpf: input.cpf,
    phone: input.phone,
  });

  const order = await prisma.order.create({
    data: {
      number: generateOrderNumber(),
      deliveryCode: generateDeliveryCode(),
      status: "PENDING",
      customerId: customer.id,
      trackingData: tracking && Object.keys(tracking).length ? JSON.stringify(tracking) : null,
      customerName: input.name,
      customerEmail: input.email,
      customerCpf: input.cpf.replace(/\D/g, ""),
      customerPhone: input.phone,
      zip: input.zip,
      street: input.street,
      streetNumber: input.number,
      complement: input.complement || null,
      district: input.district,
      city: input.city,
      state: input.state,
      subtotalCents,
      shippingCents,
      totalCents,
      items: {
        create: items.map((i) => ({
          productId: i.productId,
          name: i.name,
          image: i.image,
          volume: i.volume,
          priceCents: i.priceCents,
          quantity: i.quantity,
        })),
      },
    },
    include: { items: true },
  });

  const site = getSiteUrl();
  const checkout = await createDotfyCheckout({
    orderId: order.id,
    orderNumber: order.number,
    amountCents: order.totalCents,
    customer: {
      name: order.customerName,
      email: order.customerEmail,
      cpf: order.customerCpf,
      phone: order.customerPhone,
    },
    address: {
      zip: order.zip,
      street: order.street,
      number: order.streetNumber,
      complement: order.complement,
      district: order.district,
      city: order.city,
      state: order.state,
    },
    items: items.map((i) => ({
      sku: i.slug,
      name: i.name,
      quantity: i.quantity,
      unitPriceCents: i.priceCents,
    })),
    accessToken: order.accessToken,
    successUrl: `${site}/pedido/${order.id}?t=${order.accessToken}&status=success`,
    cancelUrl: `${site}/pedido/${order.id}?t=${order.accessToken}&status=cancel`,
    webhookUrl: `${getSiteUrl()}/api/webhooks/dotfy`,
  });

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: "AWAITING_PAYMENT",
      checkoutMode: checkout.mode,
      checkoutId: checkout.checkoutId,
      checkoutUrl: checkout.checkoutUrl,
    },
  });

  // E-mail "Recebemos seu pedido": o pedido já está salvo e com a cobrança criada. O envio roda depois
  // da resposta e nunca lança; se falhar, a compra segue válida e o e-mail fica para reenvio.
  queueOrderConfirmation(order.id);

  // PIX pela API: o QR é mostrado na própria página do pedido, que acompanha o pagamento.
  if (checkout.pix) {
    await prisma.payment.create({
      data: {
        orderId: order.id,
        externalId: checkout.checkoutId,
        status: "AWAITING_PAYMENT",
        method: "pix",
        amountCents: order.totalCents,
        pixQrCode: checkout.pix.brCode,
        rawPayload: JSON.stringify(checkout.pix.raw),
      },
    });
    return { order: updated, checkoutUrl: `/pedido/${order.id}?t=${order.accessToken}` };
  }

  return { order: updated, checkoutUrl: checkout.checkoutUrl };
}

const lastReconcile = new Map<string, number>();
const RECONCILE_INTERVAL_MS = 8000;

/**
 * Rede de segurança do webhook: consulta a cobrança na Dotfy e, se o status mudou,
 * aplica pelo mesmo caminho do webhook. Chamada pela página do pedido enquanto ele
 * aguarda pagamento. Devolve true quando o pedido foi atualizado.
 */
export async function reconcileOrderPayment(order: {
  id: string;
  status: string;
  checkoutMode: string | null;
  checkoutId: string | null;
}) {
  if (getDotfyMode() !== "live" || order.checkoutMode !== "live" || !order.checkoutId) return false;
  if (order.status !== "AWAITING_PAYMENT" || !process.env.DOTFY_API_KEY) return false;

  const now = Date.now();
  if (now - (lastReconcile.get(order.id) ?? 0) < RECONCILE_INTERVAL_MS) return false;
  lastReconcile.set(order.id, now);
  if (lastReconcile.size > 500) lastReconcile.clear();

  const charge = await fetchDotfyCharge(order.checkoutId);
  if (!charge) return false;

  if (charge.status === "AWAITING_PAYMENT") {
    // Cobrança que nasceu em fila: guarda o copia-e-cola assim que ele existir.
    if (charge.brCode) {
      await prisma.payment.updateMany({
        where: { externalId: order.checkoutId, pixQrCode: null },
        data: { pixQrCode: charge.brCode },
      });
    }
    return false;
  }

  const eventName =
    charge.status === "PAID" ? "EVENT:CHARGE_PAID" : charge.status === "CANCELED" ? "EVENT:CHARGE_EXPIRED" : "";
  if (!eventName) return false;

  const result = await processWebhookEvent(
    {
      event: eventName,
      timestamp: new Date().toISOString(),
      source: "consulta", // gerado pela loja a partir de GET /api/charges/detail, não pela Dotfy
      data: {
        id: order.checkoutId,
        status: charge.status === "PAID" ? "PAID" : "EXPIRED",
        amount: charge.amountCents,
        paymentMethod: "PIX",
        paidAt: charge.paidAt ?? null,
        netAmount: charge.feeCents != null ? charge.amountCents - charge.feeCents : undefined,
      },
    },
    true,
  );
  return result.ok;
}

/** Pedido visível ao cliente: exige o token secreto da URL (/pedido/[id]?t=...). */
export async function getOrderForCustomer(id: string, token: string | undefined) {
  if (!id || !token) return null;
  const order = await getOrder(id);
  if (!order) return null;
  const a = Buffer.from(order.accessToken);
  const b = Buffer.from(token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return order;
}

export async function getOrder(id: string) {
  return prisma.order.findUnique({
    where: { id },
    include: { items: true, payments: { orderBy: { createdAt: "desc" } } },
  });
}

/**
 * Processa um evento de webhook já verificado: registra o pagamento e atualiza o pedido.
 * Idempotente: o mesmo externalId atualiza o mesmo registro de Payment.
 */
export async function processWebhookEvent(
  rawPayload: Record<string, unknown>,
  signatureValid: boolean,
) {
  const event: NormalizedWebhookEvent = fromDotfyWebhook(rawPayload);

  const log = await prisma.webhookEvent.create({
    data: {
      eventType: event.eventType,
      externalId: event.externalId || null,
      orderId: event.orderId ?? null,
      signatureValid,
      payload: JSON.stringify(rawPayload),
    },
  });

  try {
    if (!signatureValid) throw new Error("Assinatura inválida");
    if (!isChargeEvent(rawPayload)) {
      await prisma.webhookEvent.update({ where: { id: log.id }, data: { processedAt: new Date() } });
      return { ok: false as const, error: "Evento ignorado", ignored: true as const };
    }
    if (!event.externalId) throw new Error("Evento sem id de transação");

    // Localiza o pedido pelo metadata.orderId ou pelo checkoutId.
    const order =
      (event.orderId && (await prisma.order.findUnique({ where: { id: event.orderId } }))) ||
      (await prisma.order.findFirst({ where: { checkoutId: event.externalId } }));
    if (!order) {
      // A conta Dotfy pode ter cobranças de outros sistemas: evento alheio não é erro.
      const message = `Pedido não encontrado para a transação ${event.externalId}`;
      await prisma.webhookEvent.update({ where: { id: log.id }, data: { error: message } });
      return { ok: false as const, error: message, ignored: true as const };
    }

    // A Dotfy não tem evento de estorno: cobrança paga que é estornada chega como
    // EVENT:CHARGE_EXPIRED. Só vale se o evento for posterior ao pagamento.
    if (
      event.eventType === "EVENT:CHARGE_EXPIRED" &&
      order.status === "PAID" &&
      order.paidAt &&
      event.occurredAt &&
      event.occurredAt > order.paidAt
    ) {
      event.status = "REFUNDED";
    }

    const paidAt = event.status === "PAID" ? (event.paidAt ?? new Date()) : null;

    await prisma.payment.upsert({
      where: { externalId: event.externalId },
      create: {
        orderId: order.id,
        externalId: event.externalId,
        status: event.status,
        method: event.method,
        installments: event.installments,
        amountCents: event.amountCents || order.totalCents,
        feeCents: event.feeCents,
        netCents: event.netCents,
        cardBrand: event.cardBrand,
        cardLast4: event.cardLast4,
        pixQrCode: event.pixQrCode,
        boletoUrl: event.boletoUrl,
        rawPayload: JSON.stringify(rawPayload),
        paidAt,
      },
      update: {
        status: event.status,
        method: event.method,
        installments: event.installments,
        amountCents: event.amountCents || order.totalCents,
        feeCents: event.feeCents,
        netCents: event.netCents,
        cardBrand: event.cardBrand,
        cardLast4: event.cardLast4,
        pixQrCode: event.pixQrCode,
        boletoUrl: event.boletoUrl,
        rawPayload: JSON.stringify(rawPayload),
        paidAt,
      },
    });

    // Um pedido já pago só muda para REFUNDED.
    const nextStatus: PaymentStatus =
      order.status === "PAID" && event.status !== "REFUNDED" ? "PAID" : event.status;

    // A passagem para PAID é atômica: webhook, reenvio e consulta podem chegar juntos,
    // e só quem de fato muda o status baixa estoque e dispara o pós-venda.
    let firstPaid = false;
    if (nextStatus === "PAID") {
      const claimed = await prisma.order.updateMany({
        where: { id: order.id, status: { not: "PAID" } },
        data: { status: "PAID", paidAt: order.paidAt ?? paidAt ?? new Date() },
      });
      firstPaid = claimed.count === 1;
    } else {
      await prisma.order.update({ where: { id: order.id }, data: { status: nextStatus } });
    }

    if (firstPaid) {
      // Baixa de estoque na primeira confirmação.
      const items = await prisma.orderItem.findMany({ where: { orderId: order.id } });
      await Promise.all(
        items.map((i) =>
          prisma.product.update({
            where: { id: i.productId },
            data: { stock: { decrement: i.quantity } },
          }),
        ),
      );

      // Pós-venda: avisa a ferramenta externa (n8n, Make...) que o pedido foi pago.
      // Não lança; o resultado fica em OutboundWebhook (ver /admin/pedidos).
      await dispatchOrderPaid(order.id);

      // Meta: Purchase pela API de Conversões. Também não lança; se a Meta falhar, o registro fica na
      // mesma fila e é reenviado depois, sem mexer no pedido já confirmado.
      await dispatchMetaPurchase(order.id);

      // E-mail de confirmação: se o primeiro envio ainda não saiu, tenta de novo agora (já como
      // "Pagamento confirmado"). Se já saiu, não faz nada: um e-mail por pedido + tipo.
      queueOrderConfirmation(order.id);
    }

    await prisma.webhookEvent.update({
      where: { id: log.id },
      data: { orderId: order.id, processedAt: new Date() },
    });

    return { ok: true as const, orderId: order.id, status: nextStatus };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.webhookEvent.update({ where: { id: log.id }, data: { error: message } });
    return { ok: false as const, error: message };
  }
}
