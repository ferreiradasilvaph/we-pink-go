import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { deliverWebhook, signOutbound, POSTSALE_SIGNATURE_HEADER } from "@/lib/postsale";

type Received = { headers: IncomingMessage["headers"]; body: string };

let server: Server;
let baseUrl: string;
let received: Received[] = [];
let mode: "ok" | "fail" | "hang" = "ok";

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      received.push({ headers: req.headers, body });
      if (mode === "hang") return; // nunca responde
      res.statusCode = mode === "ok" ? 200 : 500;
      res.end(mode === "ok" ? '{"ok":true}' : "boom");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("sem porta");
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("signOutbound", () => {
  it("is the HMAC-SHA256 hex of the raw body", () => {
    const expected = createHmac("sha256", "s3cret").update('{"a":1}').digest("hex");
    expect(signOutbound('{"a":1}', "s3cret")).toBe(expected);
  });
});

describe("deliverWebhook", () => {
  it("POSTs the body with a verifiable signature and event headers", async () => {
    mode = "ok";
    received = [];
    const body = JSON.stringify({ event: "order.paid", n: 1 });
    const result = await deliverWebhook({
      url: `${baseUrl}/hook`,
      secret: "s3cret",
      body,
      event: "order.paid",
      deliveryId: "wh_1",
    });

    expect(result).toEqual({ ok: true, status: 200, error: null, responseBody: '{"ok":true}' });
    expect(received).toHaveLength(1);
    const r = received[0];
    expect(r.body).toBe(body);
    expect(r.headers["content-type"]).toBe("application/json");
    expect(r.headers[POSTSALE_SIGNATURE_HEADER]).toBe(`sha256=${signOutbound(body, "s3cret")}`);
    expect(r.headers["x-pinkgo-event"]).toBe("order.paid");
    expect(r.headers["x-pinkgo-delivery"]).toBe("wh_1");
    expect(r.headers["user-agent"]).toMatch(/^PinkGo-Webhook\//);
  });

  it("omits the signature header when there is no secret", async () => {
    mode = "ok";
    received = [];
    await deliverWebhook({ url: `${baseUrl}/hook`, secret: "", body: "{}", event: "order.paid", deliveryId: "wh_2" });
    expect(received[0].headers[POSTSALE_SIGNATURE_HEADER]).toBeUndefined();
  });

  it("reports a non-2xx response as a failure with the status and body", async () => {
    mode = "fail";
    const result = await deliverWebhook({ url: `${baseUrl}/hook`, secret: "s", body: "{}", event: "order.paid", deliveryId: "wh_3" });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(500);
    expect(result.responseBody).toBe("boom");
    expect(result.error).toBe("HTTP 500");
  });

  it("reports a connection error without throwing", async () => {
    const result = await deliverWebhook({ url: "http://127.0.0.1:9/hook", secret: "s", body: "{}", event: "order.paid", deliveryId: "wh_4" });
    expect(result.ok).toBe(false);
    expect(result.status).toBeNull();
    expect(result.error).toMatch(/ECONNREFUSED|fetch failed/);
  });

  it("gives up after the timeout", async () => {
    mode = "hang";
    const result = await deliverWebhook({
      url: `${baseUrl}/hook`,
      secret: "s",
      body: "{}",
      event: "order.paid",
      deliveryId: "wh_5",
      timeoutMs: 200,
    });
    expect(result.ok).toBe(false);
    expect(result.status).toBeNull();
    expect(result.error).toMatch(/timeout|abort/i);
  });
});
