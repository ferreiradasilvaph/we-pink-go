import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import {
  buildPurchaseEvent,
  centsToValue,
  getMetaCapiConfig,
  normalizePhoneBR,
  purchaseEventId,
  sendMetaEvent,
  sha256,
  type MetaPurchaseOrder,
} from "@/lib/meta-capi";

const paidAt = new Date("2026-12-04T15:00:00.000Z");

function order(over: Partial<MetaPurchaseOrder> = {}): MetaPurchaseOrder {
  return {
    id: "ord_1",
    number: "PG-ABC123",
    customerId: "cus_1",
    customerName: "  Maria Clara da Conceição ",
    customerEmail: " Maria@Exemplo.com ",
    customerPhone: "(11) 99999-0000",
    zip: "01310-100",
    city: "São Paulo",
    state: "SP",
    totalCents: 9990,
    currency: "BRL",
    paidAt,
    trackingData: JSON.stringify({ fbp: "fb.1.1.2", fbc: "fb.1.1.abc", ip: "203.0.113.9", userAgent: "UA/1" }),
    items: [
      { productId: "prod_a", quantity: 2, priceCents: 3000 },
      { productId: "prod_b", quantity: 1, priceCents: 2000 },
    ],
    payments: [{ status: "PAID", amountCents: 9990, paidAt }],
    ...over,
  };
}

describe("centsToValue", () => {
  it("turns cents into a number in reais", () => {
    expect(centsToValue(9990)).toBe(99.9);
    expect(centsToValue(12345)).toBe(123.45);
    expect(JSON.stringify({ value: centsToValue(9990) })).toBe('{"value":99.9}');
  });
});

describe("buildPurchaseEvent", () => {
  const event = buildPurchaseEvent(order(), { siteUrl: "https://loja.exemplo.com/" });

  it("is a Purchase with the paid amount as a number and BRL", () => {
    expect(event.event_name).toBe("Purchase");
    expect(event.action_source).toBe("website");
    expect(event.custom_data.value).toBe(99.9);
    expect(typeof event.custom_data.value).toBe("number");
    expect(event.custom_data.currency).toBe("BRL");
    expect(event.custom_data.order_id).toBe("PG-ABC123");
  });

  it("uses a stable event_id per order and the payment time", () => {
    expect(event.event_id).toBe(purchaseEventId("ord_1"));
    expect(buildPurchaseEvent(order(), { siteUrl: "https://x" }).event_id).toBe(event.event_id);
    expect(event.event_time).toBe(Math.floor(paidAt.getTime() / 1000));
  });

  it("uses the amount confirmed by the gateway, not the order total, when they differ", () => {
    const e = buildPurchaseEvent(
      order({ totalCents: 9990, payments: [{ status: "PAID", amountCents: 8990, paidAt }] }),
      { siteUrl: "https://x" },
    );
    expect(e.custom_data.value).toBe(89.9);
  });

  it("lists the products by the store's product id", () => {
    expect(event.custom_data.content_ids).toEqual(["prod_a", "prod_b"]);
    expect(event.custom_data.contents[0]).toEqual({ id: "prod_a", quantity: 2, item_price: 30 });
    expect(event.custom_data.num_items).toBe(3);
  });

  it("hashes customer data and never sends it in clear text", () => {
    expect(event.user_data.em).toEqual([sha256("maria@exemplo.com")]);
    expect(event.user_data.ph).toEqual([sha256("5511999990000")]);
    expect(event.user_data.fn).toEqual([sha256("maria")]);
    expect(event.user_data.ln).toEqual([sha256("conceicao")]);
    expect(event.user_data.ct).toEqual([sha256("saopaulo")]);
    expect(event.user_data.st).toEqual([sha256("sp")]);
    expect(event.user_data.zp).toEqual([sha256("01310100")]);
    const json = JSON.stringify(event);
    expect(json.toLowerCase()).not.toContain("maria@");
    expect(json).not.toContain("99999");
    expect(json).not.toContain("Maria");
    expect(json).not.toContain("Paulo");
  });

  it("passes the browser identifiers through unhashed", () => {
    expect(event.user_data.fbp).toBe("fb.1.1.2");
    expect(event.user_data.fbc).toBe("fb.1.1.abc");
    expect(event.user_data.client_ip_address).toBe("203.0.113.9");
    expect(event.user_data.client_user_agent).toBe("UA/1");
    expect(event.event_source_url).toBe("https://loja.exemplo.com/checkout");
  });

  it("omits what it does not have", () => {
    const e = buildPurchaseEvent(order({ trackingData: null, customerId: null }), { siteUrl: "https://x" });
    expect(e.user_data).not.toHaveProperty("fbp");
    expect(e.user_data).not.toHaveProperty("external_id");
  });
});

describe("normalizePhoneBR", () => {
  it("adds the country code once", () => {
    expect(normalizePhoneBR("(11) 99999-0000")).toBe("5511999990000");
    expect(normalizePhoneBR("+55 11 99999-0000")).toBe("5511999990000");
  });
});

describe("getMetaCapiConfig", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("is disabled without the pixel id or the token", () => {
    delete process.env.NEXT_PUBLIC_META_PIXEL_ID;
    delete process.env.META_CAPI_ACCESS_TOKEN;
    expect(getMetaCapiConfig()).toBeNull();
    process.env.NEXT_PUBLIC_META_PIXEL_ID = "123";
    expect(getMetaCapiConfig()).toBeNull();
  });

  it("builds the endpoint without the token in the URL", () => {
    process.env.NEXT_PUBLIC_META_PIXEL_ID = "123";
    process.env.META_CAPI_ACCESS_TOKEN = "tok-secreto";
    delete process.env.META_GRAPH_API_URL;
    delete process.env.META_GRAPH_API_VERSION;
    const c = getMetaCapiConfig()!;
    expect(c.endpoint).toBe("https://graph.facebook.com/v24.0/123/events");
    expect(c.endpoint).not.toContain("tok-secreto");
  });
});

describe("sendMetaEvent", () => {
  let server: Server;
  let base = "";
  let mode: "ok" | "fail" = "ok";
  const bodies: string[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        bodies.push(body);
        res.statusCode = mode === "ok" ? 200 : 400;
        // A resposta de erro ecoa o token de propósito: o resultado precisa voltar mascarado.
        res.end(mode === "ok" ? '{"events_received":1}' : '{"error":{"message":"bad token tok-secreto"}}');
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("sem porta");
    base = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  const config = (testEventCode = "") => ({
    pixelId: "123",
    accessToken: "tok-secreto",
    endpoint: `${base}/v24.0/123/events`,
    testEventCode,
  });
  const event = buildPurchaseEvent(order(), { siteUrl: "https://x" });

  it("posts the event with the token in the body", async () => {
    mode = "ok";
    const r = await sendMetaEvent(config(), event);
    expect(r).toMatchObject({ ok: true, status: 200, error: null });
    const sent = JSON.parse(bodies.at(-1)!);
    expect(sent.access_token).toBe("tok-secreto");
    expect(sent.data).toHaveLength(1);
    expect(sent.data[0].event_name).toBe("Purchase");
    expect(sent).not.toHaveProperty("test_event_code");
  });

  it("adds test_event_code only when configured", async () => {
    await sendMetaEvent(config("TEST123"), event);
    expect(JSON.parse(bodies.at(-1)!).test_event_code).toBe("TEST123");
  });

  it("reports a failure without leaking the token", async () => {
    mode = "fail";
    const r = await sendMetaEvent(config(), event);
    expect(r.ok).toBe(false);
    expect(r.status).toBe(400);
    expect(r.responseBody).toContain("***");
    expect(JSON.stringify(r)).not.toContain("tok-secreto");
  });

  it("reports a network error instead of throwing", async () => {
    const r = await sendMetaEvent({ ...config(), endpoint: "http://127.0.0.1:1/x" }, event, 2000);
    expect(r.ok).toBe(false);
    expect(r.status).toBeNull();
  });
});
