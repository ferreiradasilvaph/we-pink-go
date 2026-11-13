import { describe, expect, it } from "vitest";
import { canonicalRedirect } from "@/lib/canonical";

const WWW = "www.we-pink-rosa.com.br";
const req = (over: Partial<{ host: string; forwardedHost: string | null; pathname: string; search: string }>) => ({
  host: "x.up.railway.app",
  forwardedHost: null as string | null,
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

  it("host canônico passa, direto ou via x-forwarded-host", () => {
    expect(canonicalRedirect(req({ host: WWW }), WWW)).toBeNull();
    expect(canonicalRedirect(req({ forwardedHost: WWW }), WWW)).toBeNull();
  });

  it("x-forwarded-host vence o host", () => {
    expect(canonicalRedirect(req({ host: WWW, forwardedHost: "evil.test" }), WWW)).toBe(
      "https://www.we-pink-rosa.com.br/admin",
    );
  });

  it("webhooks e retry do pós-venda nunca redirecionam", () => {
    expect(canonicalRedirect(req({ pathname: "/api/webhooks/dotfy" }), WWW)).toBeNull();
    expect(canonicalRedirect(req({ pathname: "/api/webhooks/outro" }), WWW)).toBeNull();
    expect(canonicalRedirect(req({ pathname: "/api/postsale/retry" }), WWW)).toBeNull();
    expect(canonicalRedirect(req({ pathname: "/api/postsale/retryx" }), WWW)).not.toBeNull();
  });
});
