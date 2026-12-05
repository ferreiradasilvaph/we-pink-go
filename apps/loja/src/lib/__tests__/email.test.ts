import { beforeEach, describe, expect, it } from "vitest";
import { MockEmailProvider, BrevoEmailProvider } from "@/lib/email/provider";
import {
  attemptEmail,
  isRetryDue,
  retryDelayMs,
  retryDueEmails,
  sendOrderConfirmation,
  sendTrackingAvailable,
  EMAIL_MAX_ATTEMPTS,
  type EmailDeliveryRecord,
  type EmailDeps,
  type EmailStore,
} from "@/lib/email/service";
import {
  buildOrderConfirmationEmail,
  buildTrackingAvailableEmail,
  randomSampleTrackingCode,
  sampleEmailOrder,
  type EmailOrder,
} from "@/lib/email/templates";
import { isSuperfreteUrl, isTrackingReady, normalizeTrackingUrl } from "@/lib/email/tracking";
import { createServer, type Server } from "node:http";
import { vi } from "vitest";

// orders.ts fala com o banco; aqui só interessa a função pura generateDeliveryCode.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const { generateDeliveryCode } = await import("@/lib/orders");

const brand = { storeName: "PinkGo", siteUrl: "https://loja.exemplo.com.br" };

/** Banco em memória com a mesma regra do banco real: um registro por pedido + tipo. */
function memoryStore(orders: Record<string, EmailOrder>) {
  const rows: (EmailDeliveryRecord & { locked: boolean })[] = [];
  const store: EmailStore = {
    async createIfAbsent(orderId, type, toEmail) {
      const existing = rows.find((r) => r.orderId === orderId && r.type === type);
      if (existing) return { record: { ...existing }, created: false };
      const row = { id: `em_${rows.length + 1}`, orderId, type, toEmail, status: "pending" as const, attempts: 0, lastError: null, messageId: null, lastAttemptAt: null, locked: false };
      rows.push(row);
      return { record: { ...row }, created: true };
    },
    async get(id) {
      const r = rows.find((x) => x.id === id);
      return r ? { ...r } : null;
    },
    async claim(id) {
      const r = rows.find((x) => x.id === id)!;
      if (r.status === "sent" || r.locked) return false;
      r.locked = true;
      return true;
    },
    async markSent(id, messageId, now) {
      Object.assign(rows.find((x) => x.id === id)!, { status: "sent", messageId, lastAttemptAt: now, lastError: null, locked: false });
      rows.find((x) => x.id === id)!.attempts++;
    },
    async markFailed(id, error, now) {
      Object.assign(rows.find((x) => x.id === id)!, { status: "failed", lastError: error, lastAttemptAt: now, locked: false });
      rows.find((x) => x.id === id)!.attempts++;
    },
    async listUnsent() {
      return rows.filter((r) => r.status !== "sent").map((r) => ({ ...r }));
    },
    async loadOrder(orderId) {
      return orders[orderId] ?? null;
    },
  };
  return { store, rows };
}

const SUPERFRETE_PROVISIONAL = "https://rastreamento.superfrete.com/#AE255796045BR";
const SUPERFRETE_FINAL = "https://rastreamento.superfrete.com/#AP853972375BR";

describe("templates", () => {
  it("1. order received, Pix pending, no tracking yet", () => {
    const e = buildOrderConfirmationEmail(sampleEmailOrder({ number: "PG-AAA111" }), brand);
    expect(e.subject).toBe("Recebemos seu pedido #PG-AAA111 | PinkGo");
    for (const body of [e.html, e.text]) {
      expect(body).toContain("Aguardando pagamento");
      expect(body).toContain("Total do pedido");
      expect(body).not.toContain("Pagamento confirmado");
      expect(body).not.toContain("Total pago");
      // Sem sistema de rastreio: a promessa é avisar do envio, não mandar um link.
      expect(body).toContain("Assim que o seu pedido for enviado, avisaremos você por e-mail.");
      expect(body).not.toContain("rastreio");
      expect(body).not.toContain("Rastrear meu pedido");
      expect(body).toContain("Mariana");
      expect(body).toContain("PG-AAA111");
    }
  });

  it("2. paid order with tracking already available", () => {
    const e = buildOrderConfirmationEmail(
      sampleEmailOrder({ status: "PAID", trackingUrl: SUPERFRETE_FINAL, trackingCarrier: "Correios", trackingCode: "AP853972375BR", trackingDispatched: true }),
      brand,
    );
    for (const body of [e.html, e.text]) {
      expect(body).toContain("Pagamento confirmado");
      expect(body).toContain("Total pago");
      expect(body).not.toContain("Aguardando pagamento");
      expect(body).not.toContain("Total do pedido");
      expect(body).toContain("Rastrear meu pedido");
      expect(body).toContain(SUPERFRETE_FINAL);
      expect(body).toContain("Correios");
      expect(body).toContain("AP853972375BR");
      expect(body).not.toContain("avisaremos você por e-mail");
    }
  });

  it("3. second email: tracking became available", () => {
    const e = buildTrackingAvailableEmail(
      sampleEmailOrder({ number: "PG-BBB222", status: "PAID", trackingUrl: SUPERFRETE_FINAL, trackingCarrier: "Correios", trackingCode: "AP853972375BR", trackingDispatched: true }),
      brand,
    );
    expect(e.subject).toBe("Rastreio disponível para o pedido #PG-BBB222");
    expect(e.html).toContain(`href="${SUPERFRETE_FINAL}"`);
    for (const body of [e.html, e.text]) {
      expect(body).toContain("Rastrear meu pedido");
      expect(body).toContain("Correios");
      expect(body).toContain("AP853972375BR");
    }
  });

  it("shows 'Pagamento confirmado' only for a gateway-confirmed payment", () => {
    for (const status of ["PENDING", "AWAITING_PAYMENT", "FAILED", "CANCELED", "REFUNDED"]) {
      const e = buildOrderConfirmationEmail(sampleEmailOrder({ status }), brand);
      expect(e.html).not.toContain("Pagamento confirmado");
      expect(e.html).not.toContain("Total pago");
    }
  });

  it("uses the prices, variations, shipping, discount and total saved in the order", () => {
    // O catálogo de hoje não entra aqui: o template só recebe o pedido salvo.
    const order = sampleEmailOrder({
      items: [{ name: "Perfume Antigo", volume: "50ml", quantity: 3, priceCents: 1234 }],
      subtotalCents: 3702,
      shippingCents: 1500,
      discountCents: 500,
      totalCents: 4702,
    });
    const e = buildOrderConfirmationEmail(order, brand);
    for (const body of [e.html, e.text]) {
      expect(body).toContain("Perfume Antigo");
      expect(body).toContain("50ml");
      expect(body).toContain("R$ 12,34");
      expect(body).toContain("R$ 37,02");
      expect(body).toContain("R$ 15,00");
      expect(body).toContain("- R$ 5,00");
      expect(body).toContain("R$ 47,02");
    }
  });

  it("shows free shipping and hides the discount row when there is none", () => {
    const e = buildOrderConfirmationEmail(sampleEmailOrder({ shippingCents: 0, discountCents: 0 }), brand);
    expect(e.text).toContain("Frete: Grátis");
    expect(e.text).not.toContain("Descontos");
  });

  it("escapes customer-provided text and needs no images", () => {
    const e = buildOrderConfirmationEmail(sampleEmailOrder({ customerName: "<script>x</script> Silva" }), brand);
    expect(e.html).not.toContain("<script>");
    expect(e.html).not.toContain("<img");
  });
});

describe("delivery code", () => {
  it("is random, unique-looking and does not imitate a Correios tracking code", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateDeliveryCode()));
    expect(codes.size).toBe(200);
    for (const c of codes) {
      expect(c).toMatch(/^PG-ENT-[0-9]{9}$/);
      expect(c).not.toMatch(/^[A-Z]{2}[0-9]{9}BR$/);
    }
  });

  it("appears in both e-mails with the order's own code, and is omitted for old orders", () => {
    const order = sampleEmailOrder({ deliveryCode: "PG-ENT-123456789", status: "PAID", trackingUrl: "https://transportadora.exemplo.com/x" });
    for (const e of [buildOrderConfirmationEmail(order, brand), buildTrackingAvailableEmail(order, brand)]) {
      expect(e.html).toContain("PG-ENT-123456789");
      expect(e.text).toContain("Código de entrega: PG-ENT-123456789");
      expect(e.html).not.toContain("Correios");
    }
    const old = buildOrderConfirmationEmail(sampleEmailOrder({ deliveryCode: null }), brand);
    expect(old.html).not.toContain("Código de entrega");
  });
});

describe("sample tracking code", () => {
  it("is random and in the Correios format", () => {
    const codes = new Set(Array.from({ length: 50 }, () => randomSampleTrackingCode()));
    expect(codes.size).toBeGreaterThan(45);
    for (const c of codes) expect(c).toMatch(/^AP\d{9}BR$/);
  });
});

describe("shipment notice without a tracking link (own carrier)", () => {
  const order = sampleEmailOrder({ number: "PG-CCC333", status: "PAID", deliveryCode: "PG-ENT-987654321", trackingDispatched: true });

  it("tells the customer the order was sent, with the delivery code and no tracking button", () => {
    const e = buildTrackingAvailableEmail(order, brand);
    expect(e.subject).toBe("Seu pedido #PG-CCC333 foi enviado");
    for (const body of [e.html, e.text]) {
      expect(body).toContain("saiu para entrega com a nossa transportadora");
      expect(body).toContain("PG-ENT-987654321");
      expect(body).toContain("de 2 a 10 dias úteis após o envio");
      expect(body).not.toContain("Rastrear meu pedido");
      expect(body).not.toContain("Correios");
    }
  });

  it("shows 'already sent' in the confirmation when the order has been dispatched", () => {
    const e = buildOrderConfirmationEmail(order, brand);
    expect(e.text).toContain("Seu pedido já foi enviado.");
    expect(e.html).not.toContain("Rastrear meu pedido");
  });
});

describe("tracking rules", () => {
  it("accepts only http(s) URLs and always stores https", () => {
    expect(normalizeTrackingUrl("http://rastreamento.superfrete.com/#AP853972375BR")).toBe(SUPERFRETE_FINAL);
    expect(normalizeTrackingUrl("  https://correios.com.br/x  ")).toBe("https://correios.com.br/x");
    expect(normalizeTrackingUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeTrackingUrl("ftp://exemplo.com/x")).toBeNull();
    expect(normalizeTrackingUrl("AP853972375BR")).toBeNull();
    expect(normalizeTrackingUrl("")).toBeNull();
  });

  it("recognises SuperFrete links", () => {
    expect(isSuperfreteUrl(SUPERFRETE_PROVISIONAL)).toBe(true);
    expect(isSuperfreteUrl("https://superfrete.com.evil.com/x")).toBe(false);
    expect(isSuperfreteUrl("https://correios.com.br/x")).toBe(false);
  });

  it("a SuperFrete link is not 'available' until the package is posted", () => {
    const base = { trackingCarrier: null, trackingCode: null };
    expect(isTrackingReady({ ...base, trackingUrl: SUPERFRETE_PROVISIONAL, trackingDispatched: false })).toBe(false);
    expect(isTrackingReady({ ...base, trackingUrl: SUPERFRETE_FINAL, trackingDispatched: true })).toBe(true);
    expect(isTrackingReady({ ...base, trackingUrl: "https://correios.com.br/x", trackingDispatched: false })).toBe(true);
    // Transportadora própria, sem link: marcar "Pedido enviado" já basta para avisar o cliente.
    expect(isTrackingReady({ ...base, trackingUrl: null, trackingDispatched: true })).toBe(true);
    expect(isTrackingReady({ ...base, trackingUrl: null, trackingDispatched: false })).toBe(false);
  });
});

describe("sending (mock provider)", () => {
  let provider: MockEmailProvider;
  let orders: Record<string, EmailOrder>;
  let mem: ReturnType<typeof memoryStore>;
  let deps: EmailDeps;
  let clock: Date;

  beforeEach(() => {
    provider = new MockEmailProvider();
    orders = { o1: sampleEmailOrder({ id: "o1", number: "PG-O1" }) };
    mem = memoryStore(orders);
    clock = new Date("2026-12-04T12:00:00Z");
    deps = { store: mem.store, provider, brand, now: () => clock };
  });

  it("sends the confirmation once to the customer's e-mail", async () => {
    const out = await sendOrderConfirmation("o1", deps);
    expect(out.result).toBe("sent");
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0].to.email).toBe("mariana@exemplo.com");
    expect(provider.sent[0].subject).toBe("Recebemos seu pedido #PG-O1 | PinkGo");
    expect(mem.rows[0]).toMatchObject({ type: "order_confirmation", status: "sent", attempts: 1, messageId: "mock-1" });
  });

  it("does not duplicate when the same payment webhook is processed twice or the thank-you page reloads", async () => {
    await sendOrderConfirmation("o1", deps); // pedido criado
    orders.o1.status = "PAID";
    await sendOrderConfirmation("o1", deps); // webhook de pagamento
    await sendOrderConfirmation("o1", deps); // mesmo webhook reenviado
    await sendOrderConfirmation("o1", deps); // página recarregada / consulta
    expect(provider.sent).toHaveLength(1);
    expect(mem.rows).toHaveLength(1);
  });

  it("keeps the order and leaves the e-mail for retry when Brevo is down", async () => {
    provider.failWith = "Brevo indisponível: timeout";
    const out = await sendOrderConfirmation("o1", deps);
    expect(out).toMatchObject({ result: "failed", error: "Brevo indisponível: timeout" });
    expect(provider.sent).toHaveLength(0);
    expect(orders.o1.status).toBe("AWAITING_PAYMENT"); // pedido intacto
    expect(mem.rows[0]).toMatchObject({ status: "failed", attempts: 1, lastError: "Brevo indisponível: timeout" });

    // Ainda dentro da espera: o reenvio automático não tenta.
    clock = new Date(clock.getTime() + 60_000);
    expect(await retryDueEmails(deps)).toEqual({ retried: 0, sent: 0 });

    // Brevo voltou e a espera passou: envia, já com o estado atual do pedido.
    provider.failWith = null;
    orders.o1.status = "PAID";
    clock = new Date(clock.getTime() + retryDelayMs(1));
    expect(await retryDueEmails(deps)).toEqual({ retried: 1, sent: 1 });
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0].html).toContain("Pagamento confirmado");
    expect(mem.rows[0]).toMatchObject({ status: "sent", attempts: 2, lastError: null });
  });

  it("sends the tracking e-mail on the first save and not when the same tracking is saved again", async () => {
    Object.assign(orders.o1, { trackingUrl: "https://correios.com.br/rastreio/XX123", trackingCode: "XX123" });
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("sent");
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("skipped");
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("skipped");
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0].subject).toBe("Rastreio disponível para o pedido #PG-O1");
  });

  it("does not send the tracking e-mail for the provisional SuperFrete code", async () => {
    Object.assign(orders.o1, { trackingUrl: SUPERFRETE_PROVISIONAL, trackingCode: "AE255796045BR", trackingDispatched: false });
    const out = await sendTrackingAvailable("o1", deps);
    expect(out).toMatchObject({ result: "skipped", reason: "pedido ainda não foi enviado" });
    expect(provider.sent).toHaveLength(0);
    expect(mem.rows).toHaveLength(0);

    // Pedido sem link e ainda não marcado como enviado: também não avisa.
    Object.assign(orders.o1, { trackingUrl: null, trackingCode: null });
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("skipped");
    expect(provider.sent).toHaveLength(0);

    // Objeto postado: código definitivo + confirmação do administrador → agora sim, uma vez.
    Object.assign(orders.o1, { trackingUrl: SUPERFRETE_FINAL, trackingCode: "AP853972375BR", trackingDispatched: true });
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("sent");
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0].html).toContain(SUPERFRETE_FINAL);
  });

  it("sends the shipment notice once when the admin marks the order as sent, without any link", async () => {
    Object.assign(orders.o1, { trackingDispatched: true });
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("sent");
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("skipped");
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0].subject).toBe("Seu pedido #PG-O1 foi enviado");
  });

  it("does not resend when the code changes after the customer was already told", async () => {
    Object.assign(orders.o1, { trackingUrl: SUPERFRETE_FINAL, trackingDispatched: true });
    await sendTrackingAvailable("o1", deps);
    Object.assign(orders.o1, { trackingUrl: "https://rastreamento.superfrete.com/#AP000000000BR" });
    expect((await sendTrackingAvailable("o1", deps)).result).toBe("skipped");
    expect(provider.sent).toHaveLength(1);
  });

  it("confirmation and tracking are separate messages for the same order", async () => {
    await sendOrderConfirmation("o1", deps);
    Object.assign(orders.o1, { trackingUrl: "https://correios.com.br/x" });
    await sendTrackingAvailable("o1", deps);
    expect(provider.sent.map((m) => m.subject)).toEqual([
      "Recebemos seu pedido #PG-O1 | PinkGo",
      "Rastreio disponível para o pedido #PG-O1",
    ]);
  });

  it("never sends a record twice, even if attempted again", async () => {
    await sendOrderConfirmation("o1", deps);
    expect(await attemptEmail(mem.rows[0].id, deps)).toMatchObject({ result: "skipped", reason: "já enviado" });
    expect(provider.sent).toHaveLength(1);
  });

  it("backs off between automatic retries and gives up after the limit", () => {
    expect(retryDelayMs(1)).toBe(5 * 60_000);
    expect(retryDelayMs(2)).toBe(10 * 60_000);
    expect(retryDelayMs(20)).toBe(6 * 60 * 60_000);
    const now = new Date("2026-12-04T12:00:00Z");
    expect(isRetryDue({ status: "failed", attempts: EMAIL_MAX_ATTEMPTS, lastAttemptAt: new Date(0) }, now)).toBe(false);
    expect(isRetryDue({ status: "sent", attempts: 1, lastAttemptAt: new Date(0) }, now)).toBe(false);
    expect(isRetryDue({ status: "pending", attempts: 0, lastAttemptAt: null }, now)).toBe(true);
  });
});

describe("BrevoEmailProvider (against a local fake server, no real e-mail)", () => {
  let server: Server;
  let base = "";
  let status = 201;
  const requests: { headers: Record<string, unknown>; body: Record<string, unknown> }[] = [];

  beforeEach(async () => {
    requests.length = 0;
    status = 201;
    server?.close();
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        requests.push({ headers: req.headers, body: JSON.parse(body) });
        res.statusCode = status;
        res.setHeader("content-type", "application/json");
        // O erro ecoa a chave de propósito: a mensagem precisa sair mascarada.
        res.end(status === 201 ? '{"messageId":"<abc@brevo>"}' : '{"code":"unauthorized","message":"Key not found: chave-secreta"}');
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("sem porta");
    base = `http://127.0.0.1:${addr.port}`;
    return () => {
      server.closeAllConnections();
      server.close();
    };
  });

  const provider = () => new BrevoEmailProvider({ apiKey: "chave-secreta", senderName: "PinkGo", senderEmail: "pedidos@exemplo.com", baseUrl: base });
  const message = { to: { email: "cliente@exemplo.com", name: "Cliente" }, subject: "Oi", html: "<p>oi</p>", text: "oi", tag: "order_confirmation" };

  it("posts to /v3/smtp/email with the api-key header and returns the message id", async () => {
    const out = await provider().send(message);
    expect(out.messageId).toBe("<abc@brevo>");
    expect(requests[0].headers["api-key"]).toBe("chave-secreta");
    expect(requests[0].body).toMatchObject({
      sender: { name: "PinkGo", email: "pedidos@exemplo.com" },
      to: [{ email: "cliente@exemplo.com", name: "Cliente" }],
      subject: "Oi",
      htmlContent: "<p>oi</p>",
      textContent: "oi",
      tags: ["order_confirmation"],
    });
    expect(JSON.stringify(requests[0].body)).not.toContain("chave-secreta");
  });

  it("throws an error that never contains the API key", async () => {
    status = 401;
    await expect(provider().send(message)).rejects.toThrow(/HTTP 401/);
    await provider().send(message).catch((e: Error) => expect(e.message).not.toContain("chave-secreta"));
  });

  it("reports an unreachable Brevo instead of hanging", async () => {
    const p = new BrevoEmailProvider({ apiKey: "chave-secreta", senderName: "x", senderEmail: "a@b.co", baseUrl: "http://127.0.0.1:1", timeoutMs: 2000 });
    await expect(p.send(message)).rejects.toThrow(/Brevo indisponível/);
  });
});
