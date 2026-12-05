import { prisma } from "./prisma";
import { getSiteUrl } from "./dotfy";
import {
  buildOrderPaidPayload,
  deliverWebhook,
  getPostsaleConfig,
  resolveDeliveryStatus,
  POSTSALE_EVENT_ORDER_PAID,
  type OutboundStatus,
} from "./postsale";
import { META_EVENT_PURCHASE, getMetaCapiConfig } from "./meta-capi";
import { attemptMetaDelivery } from "./meta-capi-dispatch";

// ----------------------------------------------------------------------------
// Pós-venda: parte que fala com o banco. A lógica pura (payload, assinatura,
// entrega HTTP, política de reenvio) fica em ./postsale.ts e é coberta por testes.
// ----------------------------------------------------------------------------

export const OUTBOUND_STATUS_LABEL: Record<OutboundStatus, string> = {
  PENDING: "Pendente",
  SENT: "Enviado",
  FAILED: "Falhou (vai tentar de novo)",
  DEAD: "Desistiu",
};

const ORDER_INCLUDE = { items: true, payments: { orderBy: { createdAt: "desc" as const } } };

function storeName() {
  return process.env.NEXT_PUBLIC_STORE_NAME ?? "PinkGo";
}

export type DeliveryOutcome = { id: string; ok: boolean; status: OutboundStatus; error: string | null };

/**
 * Dispara o evento `order.paid` para a ferramenta de pós-venda.
 * - Só faz algo se POSTSALE_WEBHOOK_URL estiver configurada.
 * - Um registro por pedido: chamadas repetidas não reenviam.
 * - Nunca lança: uma falha aqui não pode derrubar o processamento do webhook da Dotfy.
 */
export async function dispatchOrderPaid(orderId: string): Promise<{ skipped: string } | DeliveryOutcome> {
  try {
    const config = getPostsaleConfig();
    if (!config) return { skipped: "POSTSALE_WEBHOOK_URL não configurada" };

    const existing = await prisma.outboundWebhook.findFirst({
      where: { event: POSTSALE_EVENT_ORDER_PAID, orderId },
    });
    if (existing) return { skipped: "já disparado para este pedido" };

    const order = await prisma.order.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
    if (!order) return { skipped: "pedido não encontrado" };

    const payload = buildOrderPaidPayload(order, { siteUrl: getSiteUrl(), storeName: storeName() });
    const row = await prisma.outboundWebhook.create({
      data: { event: POSTSALE_EVENT_ORDER_PAID, orderId, url: config.url, payload: JSON.stringify(payload) },
    });
    return await attemptDelivery(row.id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[postsale] falha ao disparar webhook do pedido", orderId, message);
    return { skipped: message };
  }
}

/** Faz UMA tentativa de entrega de um registro existente e grava o resultado. */
export async function attemptDelivery(id: string): Promise<DeliveryOutcome> {
  const row = await prisma.outboundWebhook.findUniqueOrThrow({ where: { id } });
  // A fila também guarda o Purchase da Meta (API de Conversões), que tem envio próprio.
  if (row.event === META_EVENT_PURCHASE) return attemptMetaDelivery(id);
  // A URL/segredo atuais vencem: se o usuário corrigiu a configuração, o reenvio já usa a nova.
  const config = getPostsaleConfig();
  const url = config?.url ?? row.url;
  const secret = config?.secret ?? "";

  const result = await deliverWebhook({ url, secret, body: row.payload, event: row.event, deliveryId: row.id });
  const attempts = row.attempts + 1;
  const status = resolveDeliveryStatus(result.ok, attempts);

  await prisma.outboundWebhook.update({
    where: { id },
    data: {
      url,
      attempts,
      status,
      responseStatus: result.status,
      responseBody: result.responseBody,
      lastError: result.error,
      sentAt: result.ok ? new Date() : row.sentAt,
    },
  });
  return { id, ok: result.ok, status, error: result.error };
}

/**
 * Reenvia os que ainda não foram entregues (PENDING/FAILED), do mais antigo para o mais novo.
 * Cobre o pós-venda e o Purchase da Meta; cada um só entra se o seu destino estiver configurado.
 */
export async function retryFailedWebhooks(limit = 20) {
  const meta = Boolean(getMetaCapiConfig());
  const postsale = Boolean(getPostsaleConfig());
  if (!meta && !postsale) {
    return { retried: 0, sent: 0, skipped: "POSTSALE_WEBHOOK_URL e API de Conversões da Meta não configuradas" };
  }
  const rows = await prisma.outboundWebhook.findMany({
    where: {
      status: { in: ["PENDING", "FAILED"] },
      ...(meta && postsale ? {} : { event: meta ? META_EVENT_PURCHASE : { not: META_EVENT_PURCHASE } }),
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let sent = 0;
  for (const r of rows) {
    const out = await attemptDelivery(r.id);
    if (out.ok) sent++;
  }
  return { retried: rows.length, sent };
}

/**
 * Envia um `order.paid` de teste (campo `test: true`) para a ferramenta configurada.
 * Usa o pedido mais recente como base; sem pedidos, usa um exemplo fictício.
 * O registro fica sem orderId para não bloquear o disparo real daquele pedido.
 */
export async function sendTestWebhook(): Promise<DeliveryOutcome> {
  const config = getPostsaleConfig();
  if (!config) throw new Error("POSTSALE_WEBHOOK_URL não configurada");

  const latest = await prisma.order.findFirst({ orderBy: { createdAt: "desc" }, include: ORDER_INCLUDE });
  const base = latest ?? sampleOrder();
  const payload = buildOrderPaidPayload(base, { siteUrl: getSiteUrl(), storeName: storeName(), test: true });
  const row = await prisma.outboundWebhook.create({
    data: { event: POSTSALE_EVENT_ORDER_PAID, orderId: null, url: config.url, payload: JSON.stringify(payload) },
  });
  return attemptDelivery(row.id);
}

function sampleOrder() {
  const now = new Date();
  return {
    id: "exemplo",
    number: "PG-TESTE1",
    accessToken: "token-de-exemplo",
    status: "PAID",
    customerName: "Cliente de Teste",
    customerEmail: "cliente@exemplo.com",
    customerCpf: "",
    customerPhone: "(11) 99999-0000",
    zip: "01310-100",
    street: "Av. Paulista",
    streetNumber: "1000",
    complement: null,
    district: "Bela Vista",
    city: "São Paulo",
    state: "SP",
    subtotalCents: 7990,
    shippingCents: 1990,
    discountCents: 0,
    totalCents: 9980,
    currency: "BRL",
    createdAt: now,
    paidAt: now,
    items: [{ name: "Produto de exemplo", volume: "100ml", quantity: 1, priceCents: 7990, image: "/images/placeholder.jpg" }],
    payments: [{ status: "PAID", method: "pix", installments: 1, cardBrand: null, cardLast4: null, paidAt: now }],
  };
}
