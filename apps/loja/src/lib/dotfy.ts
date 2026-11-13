/**
 * Adaptador de checkout Dotfy.
 *
 * Enquanto a conta Dotfy não existe, DOTFY_MODE=sandbox usa um checkout simulado
 * interno (/checkout/sandbox/[orderId]) que dispara o MESMO webhook que a Dotfy
 * dispararia — assim todo o fluxo (pedido -> pagamento -> confirmação) já funciona.
 *
 * Quando a conta chegar:
 *   1. Preencha DOTFY_API_URL, DOTFY_API_KEY e DOTFY_WEBHOOK_SECRET no .env
 *   2. Troque DOTFY_MODE para "live"
 *   3. Ajuste os mapeadores `toDotfyPayload` e `fromDotfyWebhook` conforme a doc oficial.
 *   4. Cadastre a URL de webhook na Dotfy: {NEXT_PUBLIC_SITE_URL}/api/webhooks/dotfy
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
};

export type NormalizedWebhookEvent = {
  eventType: string;
  externalId: string; // id da transação na Dotfy
  orderId?: string; // nosso id, vindo do metadata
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
};

export function getDotfyMode(): "sandbox" | "live" {
  const mode = (process.env.DOTFY_MODE ?? "sandbox").toLowerCase();
  const hasCredentials = Boolean(process.env.DOTFY_API_KEY || process.env.DOTFY_CHECKOUT_LINK);
  return mode === "live" && hasCredentials ? "live" : "sandbox";
}

export function getSiteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** URL pública do app da loja no Railway (webhooks chegam direto aqui, sem passar pelo Worker). */
export function getLojaPublicUrl() {
  return (process.env.LOJA_PUBLIC_URL ?? getSiteUrl()).replace(/\/$/, "");
}

/** Converte nosso pedido no payload que a API da Dotfy espera. Ajuste conforme a doc oficial. */
export function toDotfyPayload(input: DotfyCheckoutInput) {
  return {
    reference_id: input.orderNumber,
    amount: input.amountCents, // centavos
    currency: "BRL",
    customer: {
      name: input.customer.name,
      email: input.customer.email,
      document: input.customer.cpf.replace(/\D/g, ""),
      phone: input.customer.phone.replace(/\D/g, ""),
    },
    shipping_address: {
      zip_code: input.address.zip.replace(/\D/g, ""),
      street: input.address.street,
      number: input.address.number,
      complement: input.address.complement ?? "",
      neighborhood: input.address.district,
      city: input.address.city,
      state: input.address.state,
      country: "BR",
    },
    items: input.items.map((i) => ({
      sku: i.sku,
      title: i.name,
      quantity: i.quantity,
      unit_price: i.unitPriceCents,
    })),
    payment_methods: ["pix", "credit_card", "boleto"],
    max_installments: 6,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    webhook_url: input.webhookUrl,
    metadata: { orderId: input.orderId, orderNumber: input.orderNumber },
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

  // ---- Modo LINK: a Dotfy fornece um link de checkout fixo ----
  const link = process.env.DOTFY_CHECKOUT_LINK;
  if (link) {
    const url = new URL(link);
    url.searchParams.set("name", input.customer.name);
    url.searchParams.set("email", input.customer.email);
    url.searchParams.set("document", input.customer.cpf.replace(/\D/g, ""));
    url.searchParams.set("phone", input.customer.phone.replace(/\D/g, ""));
    url.searchParams.set("reference", input.orderNumber);
    url.searchParams.set("order_id", input.orderId);
    return { mode, checkoutId: `link_${input.orderId}`, checkoutUrl: url.toString() };
  }

  // ---- Modo API ----
  const base = (process.env.DOTFY_API_URL ?? "").replace(/\/$/, "");
  const path = process.env.DOTFY_CHECKOUT_PATH ?? "/checkouts";
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.DOTFY_API_KEY}`,
      "Idempotency-Key": input.orderId,
    },
    body: JSON.stringify(toDotfyPayload(input)),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Dotfy respondeu ${res.status}: ${text.slice(0, 500)}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  // Campos comuns em gateways brasileiros; ajuste conforme a resposta real da Dotfy.
  const checkoutId = String(data.id ?? data.checkout_id ?? data.transaction_id ?? input.orderId);
  const checkoutUrl = String(data.checkout_url ?? data.url ?? data.payment_url ?? "");
  if (!checkoutUrl) throw new Error("Dotfy não retornou a URL de checkout.");

  return { mode, checkoutId, checkoutUrl };
}

// ----------------------------------------------------------------------------
// Webhooks
// ----------------------------------------------------------------------------

export function signPayload(rawBody: string, secret = process.env.DOTFY_WEBHOOK_SECRET ?? "") {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifySignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.DOTFY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = signPayload(rawBody, secret);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.replace(/^sha256=/, ""));
  return a.length === b.length && timingSafeEqual(a, b);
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
 * Normaliza o payload de webhook da Dotfy. O formato abaixo cobre o padrão mais
 * comum de gateways (evento + objeto de transação); adapte ao formato real.
 */
export function fromDotfyWebhook(payload: Record<string, unknown>): NormalizedWebhookEvent {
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

  const amount = Number(data.amount ?? data.total ?? data.value ?? 0);
  const amountCents = Number.isInteger(amount) && amount > 1000 ? amount : Math.round(amount * 100);

  return {
    eventType: String(payload.event ?? payload.type ?? `transaction.${rawStatus}`),
    externalId: String(data.id ?? data.transaction_id ?? payload.id ?? ""),
    orderId: metadata.orderId ? String(metadata.orderId) : undefined,
    status: STATUS_MAP[rawStatus] ?? "PENDING",
    amountCents,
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
