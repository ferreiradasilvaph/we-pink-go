/**
 * Roteamento do Worker: o que vai para a loja (Railway) e o que é asset estático da vitrine.
 * Lógica pura, sem dependências do runtime do Cloudflare, para ser testada com vitest.
 */
export const UPSTREAM_PREFIXES = ["/checkout", "/pedido", "/admin", "/api", "/loja-assets"] as const;

/** Prefixo exato ou seguido de "/" ("/apix" e "/admin-tools" não casam). */
export function isUpstreamPath(pathname: string): boolean {
  return UPSTREAM_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/**
 * Mesma requisição apontada para a loja: método, corpo (intacto, para a assinatura HMAC do
 * webhook), query e headers preservados; acrescenta X-Forwarded-Host/Proto com o domínio público
 * para o Next validar server actions e montar URLs absolutas.
 */
export function buildUpstreamRequest(req: Request, lojaOrigin: string, publicHost: string, proxySecret?: string): Request {
  const incoming = new URL(req.url);
  const target = new URL(incoming.pathname + incoming.search, lojaOrigin.replace(/\/+$/, "") + "/");

  const headers = new Headers(req.headers);
  headers.set("x-forwarded-host", publicHost);
  headers.set("x-forwarded-proto", "https");
  // Prova de que a requisição veio do Worker (a loja usa para o host canônico). Nunca aceitar do cliente.
  headers.delete("x-pinkgo-proxy");
  if (proxySecret) headers.set("x-pinkgo-proxy", proxySecret);

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const init: RequestInit & { duplex?: "half" } = {
    method: req.method,
    headers,
    body: hasBody ? req.body : null,
    redirect: "manual",
  };
  if (hasBody) init.duplex = "half";
  return new Request(target.toString(), init);
}
