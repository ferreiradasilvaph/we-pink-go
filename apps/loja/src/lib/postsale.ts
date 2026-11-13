import { createHmac } from "node:crypto";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";

// ----------------------------------------------------------------------------
// Pós-venda: webhook de saída disparado quando um pedido é confirmado como pago.
// A loja envia um POST assinado (HMAC-SHA256) para POSTSALE_WEBHOOK_URL; uma
// ferramenta externa (n8n, Make, Zapier, Z-API...) manda a mensagem ao cliente.
// ----------------------------------------------------------------------------

export const POSTSALE_EVENT_ORDER_PAID = "order.paid";

export type PostsaleOrderItem = {
  name: string;
  volume: string;
  quantity: number;
  priceCents: number;
  image: string;
};

export type PostsalePayment = {
  status: string;
  method: string | null;
  installments: number | null;
  cardBrand: string | null;
  cardLast4: string | null;
  paidAt: Date | null;
};

/** Subconjunto do Order (com itens e pagamentos) necessário para montar o payload. */
export type PostsaleOrder = {
  id: string;
  number: string;
  accessToken: string;
  status: string;
  customerName: string;
  customerEmail: string;
  customerCpf: string;
  customerPhone: string;
  zip: string;
  street: string;
  streetNumber: string;
  complement: string | null;
  district: string;
  city: string;
  state: string;
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  totalCents: number;
  currency: string;
  createdAt: Date;
  paidAt: Date | null;
  items: PostsaleOrderItem[];
  payments: PostsalePayment[];
};

export type OrderPaidPayload = {
  event: typeof POSTSALE_EVENT_ORDER_PAID;
  test: boolean;
  sentAt: string;
  store: { name: string; url: string };
  order: {
    id: string;
    number: string;
    status: string;
    createdAt: string;
    paidAt: string | null;
    trackingUrl: string;
    currency: string;
    subtotalCents: number;
    shippingCents: number;
    discountCents: number;
    totalCents: number;
    subtotalFormatted: string;
    shippingFormatted: string;
    discountFormatted: string;
    totalFormatted: string;
    items: Array<{
      name: string;
      volume: string;
      quantity: number;
      priceCents: number;
      priceFormatted: string;
      image: string;
    }>;
    shippingAddress: {
      zip: string;
      street: string;
      number: string;
      complement: string | null;
      district: string;
      city: string;
      state: string;
    };
  };
  customer: {
    name: string;
    firstName: string;
    email: string;
    phone: string;
    phoneE164: string;
  };
  payment: {
    method: string | null;
    installments: number | null;
    cardBrand: string | null;
    cardLast4: string | null;
    paidAt: string | null;
  } | null;
};

export type BuildPayloadOptions = {
  siteUrl: string;
  storeName: string;
  sentAt?: Date;
  test?: boolean;
};

/** Telefone brasileiro em E.164 (+55DDDNÚMERO). Mantém o +55 se já vier com ele. */
export function toE164BR(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  const national = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  return `+55${national}`;
}

function absoluteUrl(siteUrl: string, path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

export function buildOrderPaidPayload(order: PostsaleOrder, opts: BuildPayloadOptions): OrderPaidPayload {
  const siteUrl = opts.siteUrl.replace(/\/$/, "");
  const paid = order.payments.find((p) => p.status === "PAID") ?? null;

  return {
    event: POSTSALE_EVENT_ORDER_PAID,
    test: opts.test ?? false,
    sentAt: (opts.sentAt ?? new Date()).toISOString(),
    store: { name: opts.storeName, url: siteUrl },
    order: {
      id: order.id,
      number: order.number,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      paidAt: order.paidAt ? order.paidAt.toISOString() : null,
      trackingUrl: `${siteUrl}/pedido/${order.id}?t=${order.accessToken}`,
      currency: order.currency,
      subtotalCents: order.subtotalCents,
      shippingCents: order.shippingCents,
      discountCents: order.discountCents,
      totalCents: order.totalCents,
      subtotalFormatted: formatBRL(order.subtotalCents),
      shippingFormatted: formatBRL(order.shippingCents),
      discountFormatted: formatBRL(order.discountCents),
      totalFormatted: formatBRL(order.totalCents),
      items: order.items.map((i) => ({
        name: i.name,
        volume: i.volume,
        quantity: i.quantity,
        priceCents: i.priceCents,
        priceFormatted: formatBRL(i.priceCents),
        image: absoluteUrl(siteUrl, i.image),
      })),
      shippingAddress: {
        zip: order.zip,
        street: order.street,
        number: order.streetNumber,
        complement: order.complement,
        district: order.district,
        city: order.city,
        state: order.state,
      },
    },
    customer: {
      name: order.customerName,
      firstName: order.customerName.trim().split(/\s+/)[0] ?? "",
      email: order.customerEmail,
      phone: order.customerPhone,
      phoneE164: toE164BR(order.customerPhone),
    },
    payment: paid
      ? {
          method: paid.method,
          installments: paid.installments,
          cardBrand: paid.cardBrand,
          cardLast4: paid.cardLast4,
          paidAt: paid.paidAt ? paid.paidAt.toISOString() : null,
        }
      : null,
  };
}

// ----------------------------------------------------------------------------
// Assinatura e entrega HTTP
// ----------------------------------------------------------------------------

export const POSTSALE_SIGNATURE_HEADER = "x-pinkgo-signature";
export const POSTSALE_USER_AGENT = "PinkGo-Webhook/1.0";
const DEFAULT_TIMEOUT_MS = 8000;

export function signOutbound(rawBody: string, secret: string) {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export type DeliveryResult = {
  ok: boolean;
  status: number | null;
  error: string | null;
  responseBody: string | null;
};

export async function deliverWebhook(args: {
  url: string;
  secret: string;
  body: string;
  event: string;
  deliveryId: string;
  timeoutMs?: number;
}): Promise<DeliveryResult> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": POSTSALE_USER_AGENT,
    "x-pinkgo-event": args.event,
    "x-pinkgo-delivery": args.deliveryId,
  };
  if (args.secret) headers[POSTSALE_SIGNATURE_HEADER] = `sha256=${signOutbound(args.body, args.secret)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), args.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(args.url, { method: "POST", headers, body: args.body, signal: controller.signal });
    const responseBody = (await res.text().catch(() => "")).slice(0, 2000);
    if (!res.ok) return { ok: false, status: res.status, error: `HTTP ${res.status}`, responseBody };
    return { ok: true, status: res.status, error: null, responseBody };
  } catch (err) {
    const message = errorMessage(err);
    return { ok: false, status: null, error: message, responseBody: null };
  } finally {
    clearTimeout(timer);
  }
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "AbortError") return "timeout";
    const cause = (err as Error & { cause?: unknown }).cause;
    const causeMsg = cause instanceof Error ? cause.message : cause ? String(cause) : "";
    return causeMsg ? `${err.message}: ${causeMsg}` : err.message;
  }
  return String(err);
}

// ----------------------------------------------------------------------------
// Configuração e política de reenvio
// ----------------------------------------------------------------------------

export const POSTSALE_MAX_ATTEMPTS = 5;

/** PENDING: criado, ainda não enviado · SENT: entregue (2xx) · FAILED: falhou, pode reenviar · DEAD: esgotou as tentativas */
export type OutboundStatus = "PENDING" | "SENT" | "FAILED" | "DEAD";

export function getPostsaleConfig(): { url: string; secret: string } | null {
  const url = (process.env.POSTSALE_WEBHOOK_URL ?? "").trim();
  if (!url) return null;
  return { url, secret: (process.env.POSTSALE_WEBHOOK_SECRET ?? "").trim() };
}

export function resolveDeliveryStatus(ok: boolean, attempts: number): OutboundStatus {
  if (ok) return "SENT";
  return attempts >= POSTSALE_MAX_ATTEMPTS ? "DEAD" : "FAILED";
}
