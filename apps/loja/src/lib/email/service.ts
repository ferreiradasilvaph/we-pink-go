// Envio idempotente dos e-mails transacionais. Não conhece o Prisma: fala com o banco por EmailStore
// (implementação real em ./dispatch.ts, em memória nos testes) e com o provedor por EmailProvider.
//
// Garantias:
// - um registro por pedido + tipo (restrição de unicidade no banco) → nenhum e-mail duplicado;
// - um registro já "sent" nunca é reenviado;
// - falha do provedor vira status "failed" com o erro guardado; o pedido não é tocado;
// - reenvio automático com espera crescente entre as tentativas.

import type { EmailProvider } from "./provider";
import { renderEmail, type EmailBrand, type EmailOrder, type EmailType } from "./templates";
import { isTrackingReady } from "./tracking";

export type EmailStatus = "pending" | "sent" | "failed";

export type EmailDeliveryRecord = {
  id: string;
  orderId: string;
  type: EmailType;
  toEmail: string;
  status: EmailStatus;
  attempts: number;
  lastError: string | null;
  messageId: string | null;
  lastAttemptAt: Date | null;
};

export interface EmailStore {
  /** Cria o registro do par pedido + tipo, ou devolve o que já existe (created = false). */
  createIfAbsent(orderId: string, type: EmailType, toEmail: string): Promise<{ record: EmailDeliveryRecord; created: boolean }>;
  get(id: string): Promise<EmailDeliveryRecord | null>;
  /** Reserva o registro para uma tentativa. false se já foi enviado ou se outra tentativa está em andamento. */
  claim(id: string, now: Date): Promise<boolean>;
  markSent(id: string, messageId: string | null, now: Date): Promise<void>;
  markFailed(id: string, error: string, now: Date): Promise<void>;
  /** Registros ainda não enviados (pending/failed). */
  listUnsent(limit: number): Promise<EmailDeliveryRecord[]>;
  loadOrder(orderId: string): Promise<EmailOrder | null>;
}

export type EmailDeps = { store: EmailStore; provider: EmailProvider; brand: EmailBrand; now?: () => Date };

export type EmailOutcome =
  | { result: "sent"; id: string }
  | { result: "failed"; id: string; error: string }
  | { result: "skipped"; reason: string; id?: string };

export const EMAIL_MAX_ATTEMPTS = 6;
const BACKOFF_BASE_MS = 5 * 60 * 1000;
const BACKOFF_MAX_MS = 6 * 60 * 60 * 1000;

/** Espera antes da próxima tentativa automática: 5 min, 10, 20, 40, 80... até 6 h. */
export function retryDelayMs(attempts: number) {
  return Math.min(BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1), BACKOFF_MAX_MS);
}

export function isRetryDue(record: Pick<EmailDeliveryRecord, "status" | "attempts" | "lastAttemptAt">, now: Date) {
  if (record.status === "sent" || record.attempts >= EMAIL_MAX_ATTEMPTS) return false;
  if (!record.lastAttemptAt) return true;
  return now.getTime() - record.lastAttemptAt.getTime() >= retryDelayMs(record.attempts);
}

/** Faz UMA tentativa de envio de um registro. Nunca lança. */
export async function attemptEmail(id: string, deps: EmailDeps): Promise<EmailOutcome> {
  const now = deps.now?.() ?? new Date();
  try {
    const record = await deps.store.get(id);
    if (!record) return { result: "skipped", reason: "registro não encontrado" };
    if (record.status === "sent") return { result: "skipped", reason: "já enviado", id };
    if (!(await deps.store.claim(id, now))) return { result: "skipped", reason: "envio em andamento", id };

    try {
      // O conteúdo é montado na hora do envio, com o estado atual do pedido salvo.
      const order = await deps.store.loadOrder(record.orderId);
      if (!order) throw new Error("pedido não encontrado");
      if (record.type === "tracking_available" && !isTrackingReady(order)) {
        throw new Error("pedido ainda não foi marcado como enviado");
      }
      const email = renderEmail(record.type, order, deps.brand);
      const sent = await deps.provider.send({
        to: { email: record.toEmail, name: order.customerName },
        subject: email.subject,
        html: email.html,
        text: email.text,
        tag: record.type,
      });
      await deps.store.markSent(id, sent.messageId, now);
      return { result: "sent", id };
    } catch (err) {
      const error = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      await deps.store.markFailed(id, error, now);
      return { result: "failed", id, error };
    }
  } catch (err) {
    return { result: "skipped", reason: err instanceof Error ? err.message : String(err), id };
  }
}

/**
 * Garante o registro do e-mail (pedido + tipo) e devolve se ele acabou de ser criado.
 * Não envia: quem chama decide quando tentar (logo após a resposta, no reenvio etc.).
 */
export async function ensureEmailRecord(orderId: string, type: EmailType, deps: Pick<EmailDeps, "store">) {
  const order = await deps.store.loadOrder(orderId);
  if (!order) return null;
  return deps.store.createIfAbsent(orderId, type, order.customerEmail);
}

/** Confirmação do pedido: cria o registro se faltar e tenta enviar se ainda não foi enviado. */
export async function sendOrderConfirmation(orderId: string, deps: EmailDeps): Promise<EmailOutcome> {
  const ensured = await ensureEmailRecord(orderId, "order_confirmation", deps);
  if (!ensured) return { result: "skipped", reason: "pedido não encontrado" };
  return attemptEmail(ensured.record.id, deps);
}

/**
 * Chamado sempre que o rastreio de um pedido é salvo.
 * - Rastreio ainda não disponível (sem URL, ou código provisório da SuperFrete): não envia nada.
 * - Primeira vez com rastreio disponível: envia "Rastreio disponível".
 * - Já avisado antes (mesma URL salva de novo, ou código que mudou depois): não reenvia.
 */
export async function sendTrackingAvailable(orderId: string, deps: EmailDeps): Promise<EmailOutcome> {
  const order = await deps.store.loadOrder(orderId);
  if (!order) return { result: "skipped", reason: "pedido não encontrado" };
  if (!isTrackingReady(order)) return { result: "skipped", reason: "pedido ainda não foi enviado" };

  const { record, created } = await deps.store.createIfAbsent(orderId, "tracking_available", order.customerEmail);
  if (!created && record.status === "sent") {
    return { result: "skipped", reason: "cliente já foi avisado do rastreio", id: record.id };
  }
  return attemptEmail(record.id, deps);
}

/** Reenvio automático: tenta de novo os que ainda não saíram e cujo tempo de espera já passou. */
export async function retryDueEmails(deps: EmailDeps, limit = 20) {
  const now = deps.now?.() ?? new Date();
  const due = (await deps.store.listUnsent(limit * 3)).filter((r) => isRetryDue(r, now)).slice(0, limit);
  let sent = 0;
  for (const r of due) {
    const out = await attemptEmail(r.id, deps);
    if (out.result === "sent") sent++;
  }
  return { retried: due.length, sent };
}
