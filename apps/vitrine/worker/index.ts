import { buildUpstreamRequest, isUpstreamPath } from "./route";

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** Origem do app da loja no Railway, ex.: https://pinkgo-loja.up.railway.app */
  LOJA_ORIGIN: string;
  /** Host público do site, ex.: www.we-pink-rosa.com.br */
  PUBLIC_HOST: string;
  /** Segredo compartilhado com a loja (header x-pinkgo-proxy). Definir com `wrangler secret put PROXY_SECRET`. */
  PROXY_SECRET?: string;
}

const UNAVAILABLE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Loja indisponível</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<style>body{font-family:system-ui,sans-serif;background:#fff6fa;color:#1f0a16;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px}
h1{color:#d8006f}a{color:#d8006f}</style></head><body><div><h1>Loja temporariamente indisponível</h1>
<p>Tente de novo em alguns instantes. Seu carrinho continua salvo.</p><p><a href="/">Voltar para a vitrine</a></p></div></body></html>`;

/** URL usada pelo cron para manter a loja acordada (Render Free dorme após 15 min sem acesso). */
export function keepAliveUrl(lojaOrigin: string): string {
  return lojaOrigin.replace(/\/+$/, "") + "/api/webhooks/dotfy";
}

export default {
  /** Cron (ver wrangler.jsonc › triggers): um GET leve a cada 10 minutos evita o cold start do plano Free. */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    try {
      const res = await fetch(keepAliveUrl(env.LOJA_ORIGIN), { headers: { "user-agent": "PinkGo-KeepAlive/1.0" } });
      console.log("[worker] keep-alive", res.status);
    } catch (err) {
      console.error("[worker] keep-alive falhou", err instanceof Error ? err.message : err);
    }
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!isUpstreamPath(url.pathname)) {
      return env.ASSETS.fetch(request);
    }
    try {
      const upstream = buildUpstreamRequest(request, env.LOJA_ORIGIN, env.PUBLIC_HOST || url.host, env.PROXY_SECRET);
      return await fetch(upstream);
    } catch (err) {
      console.error("[worker] loja indisponível", err instanceof Error ? err.message : err);
      return new Response(UNAVAILABLE_HTML, {
        status: 502,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "30" },
      });
    }
  },
};
