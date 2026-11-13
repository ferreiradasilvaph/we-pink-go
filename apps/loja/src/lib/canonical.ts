/**
 * Host canônico da loja. Quando CANONICAL_HOST está definido (produção, após o corte de DNS),
 * requisições que chegam por outro host (ex.: pinkgo-loja.onrender.com) são redirecionadas para o www,
 * exceto as que precisam continuar respondendo direto no Render: webhooks e o cron do pós-venda.
 */
const EXEMPT_PREFIXES = ["/api/webhooks/"];
const EXEMPT_EXACT = new Set(["/api/postsale/retry"]);

export type CanonicalRequest = {
  host: string;
  /** Mantido só para diagnóstico: NÃO é usado na decisão (qualquer cliente pode forjá-lo). */
  forwardedHost: string | null;
  /** Valor do header x-pinkgo-proxy, que só o Worker do Cloudflare conhece. */
  proxySecret?: string | null;
  pathname: string;
  search: string;
};

export function isCanonicalExempt(pathname: string) {
  return EXEMPT_EXACT.has(pathname) || EXEMPT_PREFIXES.some((p) => pathname.startsWith(p));
}

/**
 * Devolve a URL de destino (308) ou null quando a requisição pode seguir.
 * Passa quem chega pelo próprio host canônico ou quem traz o segredo do proxy (Worker). O header
 * x-forwarded-host não entra na decisão: quem chama o Render direto poderia forjá-lo.
 */
export function canonicalRedirect(
  req: CanonicalRequest,
  canonicalHost: string | undefined,
  expectedProxySecret?: string,
): string | null {
  const canonical = canonicalHost?.trim().toLowerCase();
  if (!canonical) return null;
  if (isCanonicalExempt(req.pathname)) return null;
  const secret = expectedProxySecret?.trim();
  if (secret && req.proxySecret === secret) return null;
  if (req.host.split(",")[0].trim().toLowerCase() === canonical) return null;
  return `https://${canonical}${req.pathname}${req.search}`;
}
