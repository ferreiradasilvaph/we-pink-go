import { describe, expect, it } from "vitest";
import { buildUpstreamRequest, isUpstreamPath, UPSTREAM_PREFIXES } from "../route";
import { keepAliveUrl } from "../index";

describe("isUpstreamPath", () => {
  it.each(["/checkout", "/checkout/sandbox/1", "/pedido/x", "/admin", "/admin/clientes/1", "/api/webhooks/dotfy", "/loja-assets/_next/static/a.js"])(
    "encaminha %s para a loja",
    (p) => expect(isUpstreamPath(new URL("https://w" + p + "?t=1").pathname)).toBe(true),
  );

  it.each(["/", "/produto/x", "/images/a.webp", "/apix", "/pedidos-lista", "/_next/static/b.js", "/checkoutx", "/admin-tools"])(
    "serve %s como estático",
    (p) => expect(isUpstreamPath(new URL("https://w" + p).pathname)).toBe(false),
  );

  it("usa exatamente os cinco prefixos do desenho", () => {
    expect([...UPSTREAM_PREFIXES]).toEqual(["/checkout", "/pedido", "/admin", "/api", "/loja-assets"]);
  });
});

describe("buildUpstreamRequest", () => {
  it("troca a origem e mantém método, corpo, query e headers; acrescenta x-forwarded-*", async () => {
    const original = new Request("https://www.we-pink-rosa.com.br/api/webhooks/dotfy?x=1", {
      method: "POST",
      body: '{"a":1}',
      headers: { "x-dotfy-signature": "s", "content-type": "application/json", cookie: "pg_admin=abc" },
    });
    const r = buildUpstreamRequest(original, "https://loja.up.railway.app", "www.we-pink-rosa.com.br");
    expect(r.url).toBe("https://loja.up.railway.app/api/webhooks/dotfy?x=1");
    expect(r.method).toBe("POST");
    expect(await r.text()).toBe('{"a":1}');
    expect(r.headers.get("x-dotfy-signature")).toBe("s");
    expect(r.headers.get("cookie")).toBe("pg_admin=abc");
    expect(r.headers.get("x-forwarded-host")).toBe("www.we-pink-rosa.com.br");
    expect(r.headers.get("x-forwarded-proto")).toBe("https");
  });

  it("marca a requisição com o segredo do proxy quando configurado", () => {
    const r = buildUpstreamRequest(new Request("https://w/admin"), "https://l", "w", "s3gredo");
    expect(r.headers.get("x-pinkgo-proxy")).toBe("s3gredo");
    const semSegredo = buildUpstreamRequest(new Request("https://w/admin"), "https://l", "w");
    expect(semSegredo.headers.get("x-pinkgo-proxy")).toBeNull();
  });

  it("descarta um x-pinkgo-proxy vindo do cliente", () => {
    const r = buildUpstreamRequest(new Request("https://w/admin", { headers: { "x-pinkgo-proxy": "forjado" } }), "https://l", "w");
    expect(r.headers.get("x-pinkgo-proxy")).toBeNull();
  });

  it("aceita origem com barra final e não duplica barras", () => {
    const r = buildUpstreamRequest(new Request("https://w/admin"), "http://localhost:3002/", "w");
    expect(r.url).toBe("http://localhost:3002/admin");
  });

  it("GET não carrega corpo", () => {
    const r = buildUpstreamRequest(new Request("https://w/checkout"), "https://l", "w");
    expect(r.body).toBeNull();
  });
});

describe("keepAliveUrl", () => {
  it("aponta para uma rota leve da loja, sem barras duplicadas", () => {
    expect(keepAliveUrl("https://pinkgo-loja.onrender.com/")).toBe("https://pinkgo-loja.onrender.com/api/webhooks/dotfy");
  });
});
