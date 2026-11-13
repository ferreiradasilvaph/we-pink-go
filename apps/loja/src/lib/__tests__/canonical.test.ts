import { describe, expect, it } from "vitest";
import { canonicalRedirect } from "@/lib/canonical";

const WWW = "www.we-pink-rosa.com.br";
const req = (over: Partial<{ host: string; forwardedHost: string | null; proxySecret: string | null; pathname: string; search: string }>) => ({
  host: "pinkgo-loja.onrender.com",
  forwardedHost: null as string | null,
  proxySecret: null as string | null,
  pathname: "/admin",
  search: "",
  ...over,
});

describe("canonicalRedirect", () => {
  it("sem CANONICAL_HOST não redireciona", () => {
    expect(canonicalRedirect(req({}), undefined)).toBeNull();
    expect(canonicalRedirect(req({}), "")).toBeNull();
  });

  it("host errado redireciona preservando caminho e query", () => {
    expect(canonicalRedirect(req({ pathname: "/pedido/1", search: "?t=a" }), WWW)).toBe(
      "https://www.we-pink-rosa.com.br/pedido/1?t=a",
    );
  });

  it("host canônico direto passa", () => {
    expect(canonicalRedirect(req({ host: WWW }), WWW)).toBeNull();
  });

  it("x-forwarded-host sozinho NÃO é confiável (forjável por quem chama a loja direto)", () => {
    expect(canonicalRedirect(req({ forwardedHost: WWW }), WWW)).toBe("https://www.we-pink-rosa.com.br/admin");
  });

  it("requisição vinda do Worker com o segredo certo passa, seja qual for o host", () => {
    expect(canonicalRedirect(req({ proxySecret: "s3gredo" }), WWW, "s3gredo")).toBeNull();
  });

  it("segredo errado ou ausente redireciona", () => {
    expect(canonicalRedirect(req({ proxySecret: "outro" }), WWW, "s3gredo")).not.toBeNull();
    expect(canonicalRedirect(req({}), WWW, "s3gredo")).not.toBeNull();
  });

  it("segredo vazio no servidor nunca autoriza (não aceita header vazio)", () => {
    expect(canonicalRedirect(req({ proxySecret: "" }), WWW, "")).not.toBeNull();
  });

  it("webhooks e retry do pós-venda nunca redirecionam", () => {
    expect(canonicalRedirect(req({ pathname: "/api/webhooks/dotfy" }), WWW)).toBeNull();
    expect(canonicalRedirect(req({ pathname: "/api/webhooks/outro" }), WWW)).toBeNull();
    expect(canonicalRedirect(req({ pathname: "/api/postsale/retry" }), WWW)).toBeNull();
    expect(canonicalRedirect(req({ pathname: "/api/postsale/retryx" }), WWW)).not.toBeNull();
  });
});
