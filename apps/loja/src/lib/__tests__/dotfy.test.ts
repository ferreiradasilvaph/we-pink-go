import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fromDotfyWebhook, isChargeEvent, toDotfyPayload, verifySignature } from "../dotfy";

const SECRET = "whsec_teste";

function sign(body: string, t: number, secret = SECRET) {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

beforeEach(() => {
  vi.stubEnv("DOTFY_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("DOTFY_MODE", "live");
  vi.stubEnv("DOTFY_API_KEY", "vk_live_teste");
});
afterEach(() => vi.unstubAllEnvs());

describe("verifySignature", () => {
  const body = '{"event":"EVENT:CHARGE_PAID"}';
  const now = 1_800_000_000_000;

  it("aceita t=<ms>,v1=<hmac> sobre '<t>.<corpo>'", () => {
    expect(verifySignature(body, sign(body, now), now)).toBe(true);
  });

  it("recusa corpo alterado, segredo errado e header ausente", () => {
    expect(verifySignature(body + " ", sign(body, now), now)).toBe(false);
    expect(verifySignature(body, sign(body, now, "outro"), now)).toBe(false);
    expect(verifySignature(body, null, now)).toBe(false);
  });

  it("recusa assinatura com mais de 5 minutos", () => {
    expect(verifySignature(body, sign(body, now - 6 * 60_000), now)).toBe(false);
    expect(verifySignature(body, sign(body, now - 4 * 60_000), now)).toBe(true);
  });

  it("formato antigo (hex puro) só vale no sandbox", () => {
    const legacy = createHmac("sha256", SECRET).update(body).digest("hex");
    expect(verifySignature(body, legacy, now)).toBe(false);
    vi.stubEnv("DOTFY_MODE", "sandbox");
    expect(verifySignature(body, legacy, now)).toBe(true);
  });
});

describe("toDotfyPayload", () => {
  it("envia o valor em reais e o CPF só com dígitos", () => {
    const p = toDotfyPayload({
      orderId: "o1",
      orderNumber: "PG-ABC",
      accessToken: "t",
      amountCents: 7990,
      customer: { name: "Ana", email: "ana@exemplo.com.br", cpf: "529.982.247-25", phone: "(11) 98765-4321" },
      address: { zip: "", street: "", number: "", district: "", city: "", state: "" },
      items: [],
      successUrl: "",
      cancelUrl: "",
      webhookUrl: "",
    });
    expect(p.value).toBe(79.9);
    expect(p.customer.taxID).toBe("52998224725");
    expect(p.customer.phone).toBe("11987654321");
    expect(p.description).toContain("PG-ABC");
  });
});

describe("fromDotfyWebhook", () => {
  const paid = {
    event: "EVENT:CHARGE_PAID",
    timestamp: "2026-08-30T14:32:07.412Z",
    data: {
      id: "clx7k2p9a0003qz8f4h2m1n5b",
      brCode: "000201...",
      amount: 990,
      status: "PAID",
      paymentMethod: "PIX",
      paidAt: "2026-08-30T14:32:06.000Z",
      netAmount: 891,
    },
  };

  it("lê evento pago com valores em centavos", () => {
    const e = fromDotfyWebhook(paid);
    expect(e).toMatchObject({
      eventType: "EVENT:CHARGE_PAID",
      externalId: "clx7k2p9a0003qz8f4h2m1n5b",
      status: "PAID",
      amountCents: 990,
      netCents: 891,
      feeCents: 99,
      method: "pix",
      pixQrCode: "000201...",
    });
    expect(e.paidAt?.toISOString()).toBe("2026-08-30T14:32:06.000Z");
  });

  it("mapeia criada e expirada e ignora campos 'unavailable'", () => {
    expect(fromDotfyWebhook({ event: "EVENT:CHARGE_CREATED", data: { id: "a", status: "ACTIVE" } }).status).toBe(
      "AWAITING_PAYMENT",
    );
    const expired = fromDotfyWebhook({
      event: "EVENT:CHARGE_EXPIRED",
      data: { id: "a", status: "EXPIRED", brCode: "unavailable", qrCode: "unavailable" },
    });
    expect(expired.status).toBe("CANCELED");
    expect(expired.pixQrCode).toBeUndefined();
  });

  it("mantém o formato do sandbox interno", () => {
    const e = fromDotfyWebhook({
      event: "transaction.paid",
      data: { id: "sandbox_1", status: "paid", amount: 990, payment_method: "pix", metadata: { orderId: "o1" } },
    });
    expect(e).toMatchObject({ status: "PAID", amountCents: 990, orderId: "o1", method: "pix" });
  });

  it("só eventos de cobrança alteram pedidos", () => {
    expect(isChargeEvent(paid)).toBe(true);
    expect(isChargeEvent({ event: "EVENT:WITHDRAWAL_COMPLETED" })).toBe(false);
    expect(isChargeEvent({ event: "transaction.paid" })).toBe(true);
  });
});
