/**
 * Adaptador de pagamento Dotfy (PIX).
 *
 * DOTFY_MODE=sandbox usa um checkout simulado interno (/checkout/sandbox/[orderId]) que
 * dispara o mesmo processamento de um webhook real. DOTFY_MODE=live com DOTFY_API_KEY
 * cria uma cobrança PIX de verdade em POST {DOTFY_API_URL}/api/charges.
 *
 * Contrato real da Dotfy (docs/DOTFY.md):
 *   - base https://app.dotfy.com.br, chave em Authorization: Bearer;
 *   - `value` entra em REAIS; os webhooks trazem valores em CENTAVOS;
 *   - criar cobrança responde 200 com { success, data: { id, qrCode, qrCodeImage, paymentLink } };
 *   - webhooks assinados em X-Webhook-Signature: t=<epoch_ms>,v1=HMAC-SHA256(secret, "<t>.<corpo>");
 *   - não existe ambiente de teste: toda cobrança é real.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type PaymentStatus =
  | "PENDING"
  | "AWAITING_PAYMENT"
  | "PAID"
  | "FAILED"
  | "CANCELED"
  | "REFUNDED";

export type DotfyCheckoutInput = {
  orderId: string;
  orderNumber: string;
  accessToken: string; // segredo da URL do pedido
  amountCents: number;
  customer: { name: string; email: string; cpf: string; phone: string };
  address: {
    zip: string;
    street: string;
    number: string;
    complement?: string | null;
    district: string;
    city: string;
    state: string;
  };
  items: { name: string; quantity: number; unitPriceCents: number; sku: string }[];
  successUrl: string;
  cancelUrl: string;
  webhookUrl: string;
};

export type DotfyCheckoutResult = {
  mode: "sandbox" | "live";
  checkoutId: string;
  checkoutUrl: string;
  /** Só no modo API: dados do PIX para mostrar o QR na página do pedido. */
  pix?: {
    brCode: string | null; // copia-e-cola; null quando a cobrança nasceu em fila (queued)
    qrCodeImage: string | null;
    expiresAt: string | null;
    raw: Record<string, unknown>;
  };
};

export type NormalizedWebhookEvent = {
  eventType: string;
  externalId: string; // id da cobrança na Dotfy
  orderId?: string; // nosso id (só o sandbox interno envia)
  status: PaymentStatus;
  amountCents: number;
  method?: string;
  installments?: number;
  cardBrand?: string;
  cardLast4?: string;
  pixQrCode?: string;
  boletoUrl?: string;
  feeCents?: number;
  netCents?: number;
  paidAt?: Date;
  /** Momento do evento na Dotfy (campo `timestamp`). */
  occurredAt?: Date;
};

export function getDotfyMode(): "sandbox" | "live" {
  const mode = (process.env.DOTFY_MODE ?? "sandbox").toLowerCase();
  const hasCredentials = Boolean(process.env.DOTFY_API_KEY || process.env.DOTFY_CHECKOUT_LINK);
  return mode === "live" && hasCredentials ? "live" : "sandbox";
}

export function getSiteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002").replace(/\/$/, "");
}

/** Header onde a assinatura do webhook chega (minúsculo). */
export function getSignatureHeader() {
  return (process.env.DOTFY_SIGNATURE_HEADER || "x-webhook-signature").toLowerCase();
}

const DOTFY_DEFAULT_BASE = "https://app.dotfy.com.br";
const GENERIC_ERROR = "Não foi possível gerar o PIX agora. Tente novamente em instantes.";

function dotfyBase() {
  return (process.env.DOTFY_API_URL || DOTFY_DEFAULT_BASE).replace(/\/$/, "");
}

function dotfyHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.DOTFY_API_KEY}`,
  };
}

/** Validade do QR em segundos (a Dotfy aceita de 60 a 86400). Padrão: 1 hora. */
function chargeExpiresIn() {
  const n = Number(process.env.DOTFY_CHARGE_EXPIRES_SECONDS || 3600);
  return Number.isFinite(n) ? Math.min(86400, Math.max(60, Math.round(n))) : 3600;
}

/** Texto utilizável: a Dotfy manda a string "unavailable" quando o campo não existe. */
function usable(v: unknown): string | null {
  return typeof v === "string" && v && v !== "unavailable" ? v : null;
}

/** Converte nosso pedido no corpo de POST /api/charges. `value` vai em REAIS. */
export function toDotfyPayload(input: DotfyCheckoutInput) {
  const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "PinkGo";
  return {
    value: input.amountCents / 100,
    description: `Pedido ${input.orderNumber} · ${storeName}`.slice(0, 255),
    expiresIn: chargeExpiresIn(),
    customer: {
      name: input.customer.name,
      email: input.customer.email,
      phone: input.customer.phone.replace(/\D/g, ""),
      taxID: input.customer.cpf.replace(/\D/g, ""),
    },
  };
}

export async function createDotfyCheckout(input: DotfyCheckoutInput): Promise<DotfyCheckoutResult> {
  const mode = getDotfyMode();

  if (mode === "sandbox") {
    // URL relativa: funciona em qualquer porta/host do ambiente local.
    return {
      mode,
      checkoutId: `sandbox_${input.orderId}`,
      checkoutUrl: `/checkout/sandbox/${input.orderId}?t=${input.accessToken}`,
    };
  }

  // ---- Modo LINK: link de checkout fixo, usado só quando não há chave de API ----
  const link = process.env.DOTFY_CHECKOUT_LINK;
  if (link && !process.env.DOTFY_API_KEY) {
    const url = new URL(link);
    url.searchParams.set("name", input.customer.name);
    url.searchParams.set("email", input.customer.email);
    url.searchParams.set("document", input.customer.cpf.replace(/\D/g, ""));
    url.searchParams.set("phone", input.customer.phone.replace(/\D/g, ""));
    url.searchParams.set("reference", input.orderNumber);
    url.searchParams.set("order_id", input.orderId);
    return { mode, checkoutId: `link_${input.orderId}`, checkoutUrl: url.toString() };
  }

  // ---- Modo API: cobrança PIX ----
  const path = process.env.DOTFY_CHECKOUT_PATH || "/api/charges";
  let res: Response;
  try {
    res = await fetch(`${dotfyBase()}${path}`, {
      method: "POST",
      headers: dotfyHeaders(),
      body: JSON.stringify(toDotfyPayload(input)),
      cache: "no-store",
    });
  } catch (err) {
    console.error("[dotfy] falha de rede ao criar cobrança", err);
    throw new Error(GENERIC_ERROR);
  }

  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !body) {
    // O detalhe fica no log do servidor; o cliente vê uma mensagem neutra.
    console.error(`[dotfy] POST ${path} respondeu ${res.status}`, body?.code ?? "", body?.error ?? "");
    throw new Error(GENERIC_ERROR);
  }

  const data = (body.data ?? body) as Record<string, unknown>;
  const checkoutId = usable(data.id);
  if (!checkoutId) {
    console.error("[dotfy] resposta de criação sem id", Object.keys(data));
    throw new Error(GENERIC_ERROR);
  }

  return {
    mode,
    checkoutId,
    checkoutUrl: usable(data.paymentLink) ?? `${dotfyBase()}/p/${checkoutId}`,
    pix: {
      brCode: usable(data.qrCode) ?? usable(data.brCode),
      qrCodeImage: usable(data.qrCodeImage),
      expiresAt: usable(data.expiresAt),
      raw: data,
    },
  };
}

export type DotfyChargeState = {
  status: PaymentStatus;
  amountCents: number;
  feeCents?: number;
  paidAt?: string;
  brCode: string | null;
  qrCodeImage: string | null;
};

const DETAIL_STATUS: Record<string, PaymentStatus> = {
  completed: "PAID",
  paid: "PAID",
  pending: "AWAITING_PAYMENT",
  active: "AWAITING_PAYMENT",
  queued: "AWAITING_PAYMENT",
  expired: "CANCELED",
  failed: "FAILED",
  refunded: "REFUNDED",
};

/**
 * Consulta GET /api/charges/detail/{id} (valores em REAIS, status minúsculo).
 * Rede de segurança para quando o webhook não chega (ex.: ambiente local).
 * Devolve null se a consulta falhar ou o status for desconhecido.
 */
export async function fetchDotfyCharge(chargeId: string): Promise<DotfyChargeState | null> {
  try {
    const res = await fetch(`${dotfyBase()}/api/charges/detail/${encodeURIComponent(chargeId)}`, {
      headers: dotfyHeaders(),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const d = (await res.json()) as Record<string, unknown>;
    const status = DETAIL_STATUS[String(d.status ?? "").toLowerCase()];
    if (!status) return null;
    return {
      status,
      amountCents: Math.round(Number(d.amount ?? 0) * 100),
      feeCents: d.gatewayFee != null ? Math.round(Number(d.gatewayFee) * 100) : undefined,
      paidAt: usable(d.paidAt) ?? undefined,
      brCode: usable(d.brCode),
      qrCodeImage: usable(d.qrCodeImage),
    };
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------
// Webhooks
// ----------------------------------------------------------------------------

export function signPayload(rawBody: string, secret = process.env.DOTFY_WEBHOOK_SECRET ?? "") {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

const SIGNATURE_TOLERANCE_MS = 5 * 60 * 1000;

function safeEqual(expected: string, received: string) {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Valida a assinatura de um webhook.
 * Formato Dotfy: `t=<epoch_ms>,v1=<hex>`, com HMAC-SHA256(secret, "<t>.<corpo bruto>") e
 * tolerância de 5 minutos. O formato antigo (hex puro do corpo) só vale no sandbox interno.
 */
export function verifySignature(rawBody: string, signature: string | null, now = Date.now()): boolean {
  const secret = process.env.DOTFY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;

  const parts = new Map<string, string>();
  for (const p of signature.split(",")) {
    const i = p.indexOf("=");
    if (i > 0) parts.set(p.slice(0, i).trim(), p.slice(i + 1).trim());
  }
  const t = parts.get("t");
  const v1 = parts.get("v1");
  if (t && v1) {
    const ts = Number(t);
    if (!Number.isFinite(ts) || Math.abs(now - ts) > SIGNATURE_TOLERANCE_MS) return false;
    return safeEqual(signPayload(`${t}.${rawBody}`, secret), v1);
  }

  if (getDotfyMode() !== "sandbox") return false;
  return safeEqual(signPayload(rawBody, secret), signature.replace(/^sha256=/, ""));
}

const EVENT_STATUS: Record<string, PaymentStatus> = {
  PAID: "PAID",
  COMPLETED: "PAID",
  ACTIVE: "AWAITING_PAYMENT",
  QUEUED: "AWAITING_PAYMENT",
  PENDING: "AWAITING_PAYMENT",
  EXPIRED: "CANCELED",
  FAILED: "FAILED",
  REFUNDED: "REFUNDED",
};

const EVENT_NAME_STATUS: Record<string, PaymentStatus> = {
  "EVENT:CHARGE_PAID": "PAID",
  "EVENT:CHARGE_CREATED": "AWAITING_PAYMENT",
  "EVENT:CHARGE_EXPIRED": "CANCELED",
};

const METHOD_MAP: Record<string, string> = {
  PIX: "pix",
  BOLETO: "boleto",
  CARD: "credit_card",
  CREDIT_CARD: "credit_card",
};

function toDate(v: unknown): Date | undefined {
  const s = usable(v);
  if (!s) return undefined;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Só eventos de cobrança mudam pedidos; saque, disputa, split etc. são ignorados. */
export function isChargeEvent(payload: Record<string, unknown>) {
  const name = String(payload.event ?? "");
  return !name.startsWith("EVENT:") || name.startsWith("EVENT:CHARGE_");
}

/** Evento real da Dotfy: { event: "EVENT:CHARGE_*", timestamp, data }. Valores em centavos. */
function fromDotfyEvent(payload: Record<string, unknown>): NormalizedWebhookEvent {
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const card = (data.card ?? {}) as Record<string, unknown>;
  const boleto = (data.boleto ?? {}) as Record<string, unknown>;
  const eventType = String(payload.event);
  const amountCents = Math.round(Number(data.amount ?? 0)) || 0;
  const netCents = data.netAmount != null ? Math.round(Number(data.netAmount)) : undefined;
  const method = String(data.paymentMethod ?? "").toUpperCase();

  return {
    eventType,
    externalId: usable(data.id) ?? "",
    status:
      EVENT_STATUS[String(data.status ?? "").toUpperCase()] ?? EVENT_NAME_STATUS[eventType] ?? "PENDING",
    amountCents,
    method: method ? (METHOD_MAP[method] ?? method.toLowerCase()) : undefined,
    installments: card.installments ? Number(card.installments) : undefined,
    cardBrand: usable(card.brand) ?? undefined,
    cardLast4: usable(card.last4) ?? undefined,
    pixQrCode: usable(data.brCode) ?? usable(data.qrCode) ?? undefined,
    boletoUrl: usable(boleto.line) ?? undefined,
    feeCents: netCents != null && amountCents ? amountCents - netCents : undefined,
    netCents,
    paidAt: toDate(data.paidAt),
    occurredAt: toDate(payload.timestamp),
  };
}

const STATUS_MAP: Record<string, PaymentStatus> = {
  paid: "PAID",
  approved: "PAID",
  completed: "PAID",
  confirmed: "PAID",
  authorized: "PAID",
  pending: "AWAITING_PAYMENT",
  waiting_payment: "AWAITING_PAYMENT",
  processing: "AWAITING_PAYMENT",
  created: "PENDING",
  refused: "FAILED",
  declined: "FAILED",
  failed: "FAILED",
  expired: "CANCELED",
  canceled: "CANCELED",
  cancelled: "CANCELED",
  refunded: "REFUNDED",
  chargeback: "REFUNDED",
  chargedback: "REFUNDED",
};

/**
 * Normaliza um webhook. Eventos "EVENT:*" seguem o contrato real da Dotfy; o formato
 * genérico abaixo é o que o sandbox interno (actions/sandbox.ts) emite, em centavos.
 */
export function fromDotfyWebhook(payload: Record<string, unknown>): NormalizedWebhookEvent {
  if (typeof payload.event === "string" && payload.event.startsWith("EVENT:")) {
    return fromDotfyEvent(payload);
  }

  const data = (payload.data ?? payload.transaction ?? payload.object ?? payload) as Record<
    string,
    unknown
  >;
  const metadata = (data.metadata ?? payload.metadata ?? {}) as Record<string, unknown>;
  const card = (data.card ?? {}) as Record<string, unknown>;
  const pix = (data.pix ?? {}) as Record<string, unknown>;
  const boleto = (data.boleto ?? {}) as Record<string, unknown>;

  const rawStatus = String(data.status ?? payload.status ?? payload.event ?? "pending")
    .toLowerCase()
    .replace(/^(transaction|payment|order)[._-]/, "");

  return {
    eventType: String(payload.event ?? payload.type ?? `transaction.${rawStatus}`),
    externalId: String(data.id ?? data.transaction_id ?? payload.id ?? ""),
    orderId: metadata.orderId ? String(metadata.orderId) : undefined,
    status: STATUS_MAP[rawStatus] ?? "PENDING",
    amountCents: Math.round(Number(data.amount ?? data.total ?? data.value ?? 0)) || 0,
    method: data.payment_method ? String(data.payment_method) : undefined,
    installments: data.installments ? Number(data.installments) : undefined,
    cardBrand: card.brand ? String(card.brand) : undefined,
    cardLast4: card.last_digits ? String(card.last_digits) : undefined,
    pixQrCode: pix.qr_code ? String(pix.qr_code) : undefined,
    boletoUrl: boleto.url ? String(boleto.url) : undefined,
    feeCents: data.fee != null ? Number(data.fee) : undefined,
    netCents: data.net_amount != null ? Number(data.net_amount) : undefined,
    paidAt: data.paid_at ? new Date(String(data.paid_at)) : undefined,
  };
}
