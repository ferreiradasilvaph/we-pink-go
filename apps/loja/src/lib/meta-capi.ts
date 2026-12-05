import { createHash } from "node:crypto";

// ----------------------------------------------------------------------------
// API de Conversões da Meta: evento Purchase enviado PELO SERVIDOR quando o gateway confirma o pagamento.
// Aqui fica a parte pura (configuração, montagem do evento, envio HTTP), coberta por testes.
// A parte que fala com o banco (um envio por pedido, reenvio) está em ./meta-capi-dispatch.ts.
//
// O token (META_CAPI_ACCESS_TOKEN) só existe no servidor: entra no corpo da requisição na hora do envio,
// nunca é gravado no banco, nunca aparece em log e é mascarado em qualquer resposta guardada.
// ----------------------------------------------------------------------------

export const META_EVENT_PURCHASE = "meta.purchase";

const DEFAULT_GRAPH_URL = "https://graph.facebook.com";
const DEFAULT_GRAPH_VERSION = "v24.0";
const DEFAULT_TIMEOUT_MS = 8000;

export type MetaCapiConfig = {
  pixelId: string;
  accessToken: string;
  /** URL de envio, sem o token. */
  endpoint: string;
  /** Código da aba "Testar eventos"; vazio em operação normal. */
  testEventCode: string;
};

/** Configuração da API de Conversões, ou null se faltar o ID do Pixel ou o token (envio desativado). */
export function getMetaCapiConfig(): MetaCapiConfig | null {
  const pixelId = (process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "").trim();
  const accessToken = (process.env.META_CAPI_ACCESS_TOKEN ?? "").trim();
  if (!pixelId || !accessToken) return null;
  const base = (process.env.META_GRAPH_API_URL || DEFAULT_GRAPH_URL).replace(/\/$/, "");
  const version = (process.env.META_GRAPH_API_VERSION || DEFAULT_GRAPH_VERSION).trim();
  return {
    pixelId,
    accessToken,
    endpoint: `${base}/${version}/${pixelId}/events`,
    testEventCode: (process.env.META_TEST_EVENT_CODE ?? "").trim(),
  };
}

/** Dados do visitante guardados no pedido na hora do checkout, para a Meta casar a compra com o clique. */
export type MetaTrackingData = {
  fbp?: string;
  fbc?: string;
  ip?: string;
  userAgent?: string;
  sourceUrl?: string;
};

export function parseTrackingData(raw: string | null | undefined): MetaTrackingData {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as MetaTrackingData) : {};
  } catch {
    return {};
  }
}

/** Subconjunto do pedido necessário para montar o Purchase. */
export type MetaPurchaseOrder = {
  id: string;
  number: string;
  customerId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  zip: string;
  city: string;
  state: string;
  totalCents: number;
  currency: string;
  paidAt: Date | null;
  trackingData: string | null;
  items: { productId: string; quantity: number; priceCents: number }[];
  payments: { status: string; amountCents: number; paidAt: Date | null }[];
};

export type MetaPurchaseEvent = {
  event_name: "Purchase";
  event_time: number;
  event_id: string;
  action_source: "website";
  event_source_url: string;
  user_data: Record<string, string | string[]>;
  custom_data: {
    currency: string;
    value: number;
    order_id: string;
    content_type: "product";
    content_ids: string[];
    contents: { id: string; quantity: number; item_price: number }[];
    num_items: number;
  };
};

/** Identificador estável da compra: o mesmo pedido gera sempre o mesmo event_id (a Meta deduplica por ele). */
export function purchaseEventId(orderId: string) {
  return `purchase_${orderId}`;
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** Sem acentos, minúsculo e só letras/números: formato que a Meta pede antes do hash de nome e cidade. */
function plain(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function hashed(value: string): string[] | undefined {
  return value ? [sha256(value)] : undefined;
}

/** Telefone só com dígitos e com o código do país (55). */
export function normalizePhoneBR(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
}

/** Centavos → reais como número (9990 → 99.9). Nunca string, nunca centavos. */
export function centsToValue(cents: number) {
  return Math.round(cents) / 100;
}

/**
 * Monta o Purchase de um pedido pago.
 * `value` é o total efetivamente pago: o valor do pagamento confirmado pelo gateway (o total do pedido só
 * entra se o gateway não tiver informado o valor).
 */
export function buildPurchaseEvent(order: MetaPurchaseOrder, opts: { siteUrl: string; now?: Date }): MetaPurchaseEvent {
  const paid = order.payments.find((p) => p.status === "PAID");
  const paidCents = paid?.amountCents || order.totalCents;
  const paidAt = paid?.paidAt ?? order.paidAt ?? opts.now ?? new Date();
  const tracking = parseTrackingData(order.trackingData);
  const names = order.customerName.trim().split(/\s+/);

  const user: Record<string, string | string[] | undefined> = {
    em: hashed(order.customerEmail.trim().toLowerCase()),
    ph: hashed(normalizePhoneBR(order.customerPhone)),
    fn: hashed(plain(names[0] ?? "")),
    ln: hashed(names.length > 1 ? plain(names[names.length - 1]) : ""),
    ct: hashed(plain(order.city)),
    st: hashed(plain(order.state)),
    zp: hashed(order.zip.replace(/\D/g, "")),
    country: hashed("br"),
    external_id: hashed(order.customerId ?? ""),
    fbp: tracking.fbp || undefined,
    fbc: tracking.fbc || undefined,
    client_ip_address: tracking.ip || undefined,
    client_user_agent: tracking.userAgent || undefined,
  };
  const user_data = Object.fromEntries(
    Object.entries(user).filter((e): e is [string, string | string[]] => e[1] !== undefined),
  );

  const siteUrl = opts.siteUrl.replace(/\/$/, "");
  return {
    event_name: "Purchase",
    event_time: Math.floor(paidAt.getTime() / 1000),
    event_id: purchaseEventId(order.id),
    action_source: "website",
    event_source_url: tracking.sourceUrl || `${siteUrl}/checkout`,
    user_data,
    custom_data: {
      currency: order.currency || "BRL",
      value: centsToValue(paidCents),
      order_id: order.number,
      content_type: "product",
      content_ids: order.items.map((i) => i.productId),
      contents: order.items.map((i) => ({
        id: i.productId,
        quantity: i.quantity,
        item_price: centsToValue(i.priceCents),
      })),
      num_items: order.items.reduce((n, i) => n + i.quantity, 0),
    },
  };
}

export type MetaDeliveryResult = {
  ok: boolean;
  status: number | null;
  error: string | null;
  responseBody: string | null;
};

/** Faz UMA tentativa de envio. Nunca lança; o token é mascarado em tudo que volta daqui. */
export async function sendMetaEvent(
  config: MetaCapiConfig,
  event: MetaPurchaseEvent,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<MetaDeliveryResult> {
  const mask = (text: string) => text.split(config.accessToken).join("***");
  const body = JSON.stringify({
    data: [event],
    ...(config.testEventCode ? { test_event_code: config.testEventCode } : {}),
    access_token: config.accessToken,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(config.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: controller.signal,
      cache: "no-store",
    });
    const responseBody = mask((await res.text().catch(() => "")).slice(0, 2000));
    if (!res.ok) return { ok: false, status: res.status, error: `HTTP ${res.status}`, responseBody };
    return { ok: true, status: res.status, error: null, responseBody };
  } catch (err) {
    const message =
      err instanceof Error ? (err.name === "AbortError" ? "timeout" : err.message) : String(err);
    return { ok: false, status: null, error: mask(message), responseBody: null };
  } finally {
    clearTimeout(timer);
  }
}
