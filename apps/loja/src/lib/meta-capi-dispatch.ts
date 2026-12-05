import { prisma } from "./prisma";
import { getSiteUrl } from "./dotfy";
import {
  buildPurchaseEvent,
  getMetaCapiConfig,
  sendMetaEvent,
  META_EVENT_PURCHASE,
  type MetaPurchaseEvent,
} from "./meta-capi";
import { resolveDeliveryStatus, type OutboundStatus } from "./postsale";

// ----------------------------------------------------------------------------
// Purchase da Meta: parte que fala com o banco.
// Cada pedido pago ganha UM registro em OutboundWebhook (event = "meta.purchase"), a mesma fila do
// pós-venda: fica visível em /admin/pedidos e é reenviada por /api/postsale/retry enquanto falhar.
// ----------------------------------------------------------------------------

export type MetaOutcome = { id: string; ok: boolean; status: OutboundStatus; error: string | null };

/**
 * Envia o Purchase de um pedido que acabou de ser confirmado como pago.
 * - Só é chamado na primeira passagem do pedido para PAID (ver processWebhookEvent em orders.ts).
 * - Um registro por pedido: webhook reenviado pelo gateway não gera outra compra.
 * - Nunca lança: falha da Meta não pode afetar a confirmação do pagamento do cliente.
 */
export async function dispatchMetaPurchase(orderId: string): Promise<{ skipped: string } | MetaOutcome> {
  try {
    const config = getMetaCapiConfig();
    if (!config) return { skipped: "NEXT_PUBLIC_META_PIXEL_ID ou META_CAPI_ACCESS_TOKEN não configurados" };

    const existing = await prisma.outboundWebhook.findFirst({ where: { event: META_EVENT_PURCHASE, orderId } });
    if (existing) return { skipped: "Purchase já registrado para este pedido" };

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, payments: { orderBy: { createdAt: "desc" } } },
    });
    if (!order) return { skipped: "pedido não encontrado" };
    if (order.status !== "PAID") return { skipped: "pedido não está pago" };

    const event = buildPurchaseEvent(order, { siteUrl: getSiteUrl() });
    const row = await prisma.outboundWebhook.create({
      data: { event: META_EVENT_PURCHASE, orderId, url: config.endpoint, payload: JSON.stringify(event) },
    });
    return await attemptMetaDelivery(row.id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[meta] falha ao registrar o Purchase do pedido", orderId, message);
    return { skipped: message };
  }
}

/** Faz UMA tentativa de envio de um registro existente e grava o resultado. */
export async function attemptMetaDelivery(id: string): Promise<MetaOutcome> {
  const row = await prisma.outboundWebhook.findUniqueOrThrow({ where: { id } });
  const config = getMetaCapiConfig();
  if (!config) {
    return { id, ok: false, status: row.status as OutboundStatus, error: "API de Conversões da Meta não configurada" };
  }

  // O evento guardado é reenviado como está: mesmo event_id e mesmo event_time em todas as tentativas.
  const event = JSON.parse(row.payload) as MetaPurchaseEvent;
  const result = await sendMetaEvent(config, event);
  const attempts = row.attempts + 1;
  const status = resolveDeliveryStatus(result.ok, attempts);

  await prisma.outboundWebhook.update({
    where: { id },
    data: {
      url: config.endpoint,
      attempts,
      status,
      responseStatus: result.status,
      responseBody: result.responseBody,
      lastError: result.error,
      sentAt: result.ok ? new Date() : row.sentAt,
    },
  });
  if (!result.ok) console.error(`[meta] Purchase do registro ${id} não foi aceito: ${result.error}`);
  return { id, ok: result.ok, status, error: result.error };
}
