// Worker customizado: reaproveita o handler HTTP gerado pelo OpenNext e acrescenta o cron do pós-venda.
// Padrão documentado em https://opennext.js.org/cloudflare/howtos/custom-worker
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- gerado por `opennextjs-cloudflare build`, não existe antes do build
// @ts-ignore
import { default as handler } from "./.open-next/worker.js";

type Env = {
  NEXT_PUBLIC_SITE_URL?: string;
  CRON_SECRET?: string;
};

export default {
  fetch: handler.fetch,

  /** Cron (wrangler.jsonc > triggers): reenvia webhooks de pós-venda pendentes via a própria rota da app. */
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    const site = (env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
    if (!site || !env.CRON_SECRET) return;
    ctx.waitUntil(
      fetch(`${site}/api/postsale/retry`, {
        headers: { authorization: `Bearer ${env.CRON_SECRET}`, "user-agent": "PinkGo-Cron/1.0" },
      })
        .then((r) => console.log(`[cron] postsale retry -> ${r.status}`))
        .catch((e) => console.error("[cron] postsale retry falhou", e)),
    );
  },
} satisfies ExportedHandler<Env>;

// Durable Objects exigidos pelo OpenNext ficam disponíveis quando configurados; não usados aqui
// (cache estático somente leitura), então não há re-export.
