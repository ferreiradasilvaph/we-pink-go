// E-mails transacionais: parte que fala com o banco (Prisma) e com o ciclo de vida da requisição.
// A lógica (idempotência, reenvio, regras de rastreio) está em ./service.ts e ./tracking.ts.

import { after } from "next/server";
import { prisma } from "../prisma";
import { getSiteUrl } from "../dotfy";
import { getEmailProvider } from "./provider";
import {
  attemptEmail,
  retryDueEmails,
  sendOrderConfirmation,
  sendTrackingAvailable,
  type EmailDeliveryRecord,
  type EmailDeps,
  type EmailOutcome,
  type EmailStore,
} from "./service";
import { renderEmail, sampleEmailOrder, type EmailBrand, type EmailOrder, type EmailType } from "./templates";
import { isTrackingReady, normalizeTrackingUrl } from "./tracking";

/** Uma tentativa "em andamento" há mais que isso é considerada abandonada e pode ser retomada. */
const LOCK_TTL_MS = 2 * 60 * 1000;

function toRecord(row: {
  id: string; orderId: string; type: string; toEmail: string; status: string; attempts: number;
  lastError: string | null; messageId: string | null; lastAttemptAt: Date | null;
}): EmailDeliveryRecord {
  return { ...row, type: row.type as EmailType, status: row.status as EmailDeliveryRecord["status"] };
}

export const prismaEmailStore: EmailStore = {
  async createIfAbsent(orderId, type, toEmail) {
    const existing = await prisma.emailDelivery.findUnique({ where: { orderId_type: { orderId, type } } });
    if (existing) return { record: toRecord(existing), created: false };
    try {
      const row = await prisma.emailDelivery.create({ data: { orderId, type, toEmail } });
      return { record: toRecord(row), created: true };
    } catch (err) {
      // Duas requisições ao mesmo tempo: a restrição única do banco deixa passar só uma.
      const again = await prisma.emailDelivery.findUnique({ where: { orderId_type: { orderId, type } } });
      if (again) return { record: toRecord(again), created: false };
      throw err;
    }
  },
  async get(id) {
    const row = await prisma.emailDelivery.findUnique({ where: { id } });
    return row ? toRecord(row) : null;
  },
  async claim(id, now) {
    const claimed = await prisma.emailDelivery.updateMany({
      where: {
        id,
        status: { not: "sent" },
        OR: [{ lockedAt: null }, { lockedAt: { lt: new Date(now.getTime() - LOCK_TTL_MS) } }],
      },
      data: { lockedAt: now },
    });
    return claimed.count === 1;
  },
  async markSent(id, messageId, now) {
    await prisma.emailDelivery.update({
      where: { id },
      data: { status: "sent", messageId, sentAt: now, lastAttemptAt: now, lastError: null, lockedAt: null, attempts: { increment: 1 } },
    });
  },
  async markFailed(id, error, now) {
    await prisma.emailDelivery.update({
      where: { id },
      data: { status: "failed", lastError: error, lastAttemptAt: now, lockedAt: null, attempts: { increment: 1 } },
    });
  },
  async listUnsent(limit) {
    const rows = await prisma.emailDelivery.findMany({
      where: { status: { in: ["pending", "failed"] } },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    return rows.map(toRecord);
  },
  async loadOrder(orderId) {
    return prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  },
};

export function getEmailBrand(): EmailBrand {
  return { storeName: process.env.NEXT_PUBLIC_STORE_NAME ?? "PinkGo", siteUrl: getSiteUrl() };
}

/** Dependências reais, ou null quando o envio de e-mails está desativado (produção sem Brevo configurada). */
export function getEmailDeps(): EmailDeps | null {
  const provider = getEmailProvider();
  return provider ? { store: prismaEmailStore, provider, brand: getEmailBrand() } : null;
}

/** Roda depois que a resposta foi enviada; fora de uma requisição (scripts, testes), roda em segundo plano. */
function runAfterResponse(task: () => Promise<unknown>) {
  const safe = () => task().catch((err) => console.error("[email] tarefa falhou:", err instanceof Error ? err.message : err));
  try {
    after(safe);
  } catch {
    void safe();
  }
}

function logOutcome(what: string, orderId: string, out: EmailOutcome) {
  if (out.result === "failed") console.error(`[email] ${what} do pedido ${orderId} falhou: ${out.error}`);
}

/**
 * Agenda o e-mail de confirmação de um pedido salvo. Chamado na criação do pedido e de novo quando o
 * pagamento é confirmado (só reenvia se o primeiro envio não saiu). Nunca lança e não bloqueia a resposta.
 */
export function queueOrderConfirmation(orderId: string) {
  try {
    const deps = getEmailDeps();
    if (!deps) return;
    runAfterResponse(async () => logOutcome("confirmação", orderId, await sendOrderConfirmation(orderId, deps)));
  } catch (err) {
    console.error("[email] não foi possível agendar a confirmação:", err instanceof Error ? err.message : err);
  }
}

export type SaveTrackingInput = { url: string; carrier: string; code: string; dispatched: boolean };

/**
 * Salva o rastreio de um pedido (painel) e, se for o caso, avisa o cliente.
 * Regras em ./tracking.ts e sendTrackingAvailable (./service.ts).
 */
export async function saveOrderTracking(orderId: string, input: SaveTrackingInput): Promise<{ ok: boolean; message: string }> {
  const rawUrl = input.url.trim();
  const url = rawUrl ? normalizeTrackingUrl(rawUrl) : null;
  if (rawUrl && !url) return { ok: false, message: "URL de rastreio inválida. Use um endereço completo começando com http:// ou https://." };

  const before = await prisma.order.findUnique({
    where: { id: orderId },
    include: { emailDeliveries: { where: { type: "tracking_available" } } },
  });
  if (!before) return { ok: false, message: "Pedido não encontrado." };

  const data = {
    trackingUrl: url,
    trackingCarrier: input.carrier.trim() || null,
    trackingCode: input.code.trim() || null,
    trackingDispatched: input.dispatched,
    // Data do envio: gravada na primeira vez que o administrador marca "Pedido enviado".
    dispatchedAt: input.dispatched ? (before.dispatchedAt ?? new Date()) : null,
  };
  await prisma.order.update({ where: { id: orderId }, data });

  const alreadyNotified = before.emailDeliveries.some((d) => d.status === "sent");
  if (alreadyNotified) {
    // Decisão: o rastreio pode mudar depois do aviso (a SuperFrete troca o código na postagem). O pedido é
    // atualizado e a página do pedido passa a mostrar o link novo, mas o mesmo tipo de e-mail não é reenviado.
    if (before.trackingUrl !== data.trackingUrl || before.trackingCode !== data.trackingCode) {
      console.log(`[email] rastreio do pedido ${before.number} mudou depois do aviso; pedido atualizado, e-mail não reenviado`);
    }
    return { ok: true, message: "Entrega salva. O cliente já tinha sido avisado do envio, então nenhum e-mail novo foi enviado." };
  }

  if (!isTrackingReady(data)) {
    return {
      ok: true,
      message: url
        ? "Entrega salva, sem avisar o cliente: link da SuperFrete só é enviado depois que você marcar \"Pedido enviado\" (o primeiro código é provisório)."
        : "Entrega salva. O cliente será avisado quando você marcar \"Pedido enviado\".",
    };
  }

  const deps = getEmailDeps();
  if (!deps) return { ok: true, message: "Entrega salva. E-mails desativados: configure a Brevo para avisar o cliente." };
  const out = await sendTrackingAvailable(orderId, deps);
  logOutcome("aviso de rastreio", orderId, out);
  if (out.result === "sent") return { ok: true, message: "Entrega salva e e-mail de envio enviado ao cliente." };
  if (out.result === "failed") return { ok: true, message: `Entrega salva, mas o e-mail falhou (${out.error}). Ele será reenviado automaticamente.` };
  return { ok: true, message: `Entrega salva. E-mail não enviado: ${out.reason}.` };
}

/** Reenvio manual de um registro (botão do painel). */
export async function resendEmail(id: string): Promise<EmailOutcome> {
  const deps = getEmailDeps();
  if (!deps) return { result: "skipped", reason: "e-mails desativados: configure a Brevo" };
  return attemptEmail(id, deps);
}

/** Reenvio automático (tarefa agendada, junto com /api/postsale/retry). */
export async function retryPendingEmails() {
  const deps = getEmailDeps();
  if (!deps) return { retried: 0, sent: 0, skipped: "Brevo não configurada" };
  return retryDueEmails(deps);
}

/**
 * Envia um e-mail de TESTE (pedido fictício) para um endereço escolhido pelo administrador.
 * Não cria registro de envio nem toca em pedidos reais.
 */
export async function sendTestEmail(to: string, type: EmailType): Promise<{ ok: boolean; message: string }> {
  const provider = getEmailProvider();
  if (!provider) return { ok: false, message: "Brevo não configurada (BREVO_API_KEY e BREVO_SENDER_EMAIL)." };
  const order: EmailOrder =
    type === "tracking_available" ? sampleEmailOrder({ status: "PAID", trackingDispatched: true }) : sampleEmailOrder();
  const email = renderEmail(type, order, getEmailBrand());
  try {
    const sent = await provider.send({ to: { email: to }, subject: `[TESTE] ${email.subject}`, html: email.html, text: email.text, tag: "test" });
    return { ok: true, message: `Teste enviado por ${provider.name}${sent.messageId ? ` (id ${sent.messageId})` : ""}.` };
  } catch (err) {
    return { ok: false, message: `Teste falhou: ${err instanceof Error ? err.message : String(err)}` };
  }
}
