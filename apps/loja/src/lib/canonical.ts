/**
 * Host canônico da loja. Quando CANONICAL_HOST está definido (produção, após o corte de DNS),
 * requisições que chegam por outro host (ex.: *.up.railway.app) são redirecionadas para o www,
 * exceto as que precisam continuar respondendo direto no Railway: webhooks e o cron do pós-venda.
 */
const EXEMPT_PREFIXES = ["/api/webhooks/"];
const EXEMPT_EXACT = new Set(["/api/postsale/retry"]);

export type CanonicalRequest = {
  host: string;
  forwardedHost: string | null;
  pathname: string;
  search: string;
};

export function isCanonicalExempt(pathname: string) {
  return EXEMPT_EXACT.has(pathname) || EXEMPT_PREFIXES.some((p) => pathname.startsWith(p));
}

/** Devolve a URL de destino (308) ou null quando a requisição pode seguir. */
export function canonicalRedirect(req: CanonicalRequest, canonicalHost: string | undefined): string | null {
  const canonical = canonicalHost?.trim().toLowerCase();
  if (!canonical) return null;
  if (isCanonicalExempt(req.pathname)) return null;
  const effective = (req.forwardedHost ?? req.host).split(",")[0].trim().toLowerCase();
  if (effective === canonical) return null;
  return `https://${canonical}${req.pathname}${req.search}`;
}
