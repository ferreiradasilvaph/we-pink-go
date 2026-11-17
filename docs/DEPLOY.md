# Publicação: app única em Cloudflare Workers (Free) + banco no Neon (Free)

Desenho e decisões: `docs/superpowers/specs/2026-11-17-vercel-app-unica-design.md` (a junção das apps) e os adendos
no fim dele (Vercel → Render → **Cloudflare Workers**, por custo: sem cartão e sem mensalidade).

## Arquitetura em produção

| Peça | Onde | O quê |
|---|---|---|
| **App** (`apps/loja`) | Cloudflare Worker `pinkgo` (OpenNext) | tudo: catálogo (HTML estático servido pelos Static Assets), carrinho, `/checkout`, `/pedido`, `/admin`, `/api/*`, webhooks da Dotfy, pós-venda, fotos (`/images`) |
| **Banco** | Neon Postgres (plano Free, projeto `my-first-project`, São Paulo) | Prisma com driver `pg` (driver adapters); migrations em `apps/loja/prisma/migrations/`, aplicadas pelo GitHub Actions antes do deploy |
| **Cron** | Cron Trigger do próprio Worker (`wrangler.jsonc` → `triggers.crons`) | a cada 10 min chama `GET /api/postsale/retry` com `Bearer CRON_SECRET` (reenvio do pós-venda) |
| **Deploy** | GitHub Actions (`.github/workflows/deploy.yml`) | a cada push em `master`: checagens → `prisma migrate deploy` → `opennextjs-cloudflare deploy` |
| **DNS** | ver "Domínio" abaixo | `pinkgo.operza.com.br` |

O catálogo (nomes, preços, fotos) vive em `packages/shared/catalog`: as páginas de catálogo são geradas no build e viram arquivos estáticos; o banco recebe o mesmo conteúdo via migration SQL gerada. Estoque e preço **reais** são conferidos no navegador em `GET /api/catalogo/disponibilidade`, e o checkout sempre recalcula tudo pelo banco.

> **Plano Free do Workers.** 100 mil requisições/dia, 10 ms de CPU por requisição, sem cartão. Páginas estáticas e fotos saem dos Static Assets e não gastam CPU; checkout, pedido, admin e APIs gastam pouco. O limite de tamanho (64 MiB descomprimido) está longe: o Worker tem ~9 MiB.

## Como funciona o build

`npm run cf:build` (em `apps/loja`) roda `next build` e depois o OpenNext, que gera `.open-next/worker.js` + `.open-next/assets`. O Worker publicado é `apps/loja/worker.ts`, que reaproveita o handler do OpenNext e acrescenta o `scheduled` do cron. Prisma: `prisma-client-js` com `driverAdapters`, sem `output`, e `serverExternalPackages` no `next.config.ts`, porque o OpenNext aplica um patch no cliente gerado para carregar o engine WASM como módulo (o workerd proíbe compilar WASM em tempo de execução). Em `src/lib/prisma.ts`, no workerd cada requisição cria seu cliente (`maxUses: 1`); no Node (dev) há um singleton.

## Desenvolvimento local

```bash
docker run -d --name pinkgo-pg -e POSTGRES_USER=pinkgo -e POSTGRES_PASSWORD=pinkgo -e POSTGRES_DB=pinkgo_dev -p 5433:5432 postgres:17-alpine
cp apps/loja/.env.example apps/loja/.env   # DATABASE_URL já aponta para o Docker acima
npm install
npm run db:migrate:deploy -w apps/loja      # tabelas + catálogo
npm run dev                                 # Next em http://localhost:3002 (rápido, com HMR)
```

Para testar **como no Cloudflare** (workerd local, mesmo bundle da produção):

```bash
cp apps/loja/.dev.vars.example apps/loja/.dev.vars
npm run cf:preview                          # http://localhost:8788
```

Admin em `/admin` com o `ADMIN_TOKEN` do `.env`/`.dev.vars`. Sem conta Dotfy o checkout roda em **modo sandbox**.
Checagens: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Primeiro deploy (manual, pelo CLI)

1. `npx wrangler login` dentro de `apps/loja` (abre o navegador; conta Cloudflare do dono da loja).
2. Segredos do Worker (cada comando pede o valor no terminal; nada fica no repositório):
   ```bash
   cd apps/loja
   npx wrangler secret put DATABASE_URL          # connection string do Neon (pooled, sslmode=require)
   npx wrangler secret put ADMIN_TOKEN           # ex.: openssl rand -hex 24
   npx wrangler secret put CRON_SECRET           # ex.: openssl rand -hex 32
   npx wrangler secret put DOTFY_WEBHOOK_SECRET  # ex.: openssl rand -hex 32
   # opcionais: POSTSALE_WEBHOOK_URL, POSTSALE_WEBHOOK_SECRET, DOTFY_API_KEY etc.
   ```
   Variáveis públicas (`NEXT_PUBLIC_*`, fretes, `DOTFY_MODE`) já estão em `wrangler.jsonc` e `.env.production`.
3. `npm run cf:deploy` (na raiz ou em `apps/loja`). O Worker sobe em `https://pinkgo.<sua-conta>.workers.dev`.
4. Smoke nesse endereço: home com fotos, produto → adicionar → `/checkout`, pagamento sandbox até `/pedido/[id]`, `/admin/login`.

## Deploy automático (GitHub Actions)

`.github/workflows/deploy.yml` roda a cada push em `master`. Cadastre em **Settings → Secrets and variables → Actions** do repositório:

| Secret | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | token criado em dash.cloudflare.com → My Profile → API Tokens, modelo **Edit Cloudflare Workers** |
| `CLOUDFLARE_ACCOUNT_ID` | id da conta (Workers & Pages → visão geral, coluna da direita) |
| `DATABASE_URL` | mesma string do Neon; usada só para `prisma migrate deploy` |

Os segredos do Worker (passo 2 acima) são definidos uma vez pelo `wrangler secret put` e sobrevivem aos deploys.

## Domínio `pinkgo.operza.com.br`

O Workers só liga um domínio próprio (**Custom Domain**) quando a zona DNS está no Cloudflare. Hoje `operza.com.br` usa os nameservers da GoDaddy, então há duas opções:

1. **Mover o DNS de `operza.com.br` para o Cloudflare (recomendado, gratuito).** Em dash.cloudflare.com → Add a site → `operza.com.br` → plano Free. O Cloudflare importa os registros existentes; confira a lista e troque na GoDaddy os nameservers pelos dois que o Cloudflare indicar. Depois, no Worker: **Settings → Domains & Routes → Add → Custom Domain** → `pinkgo.operza.com.br`. O registro A `pinkgo → 216.24.57.1` feito para o Render deve ser **apagado** (o Cloudflare cria o registro certo sozinho). Certificado automático.
2. **Ficar no `workers.dev`** (`https://pinkgo.<sua-conta>.workers.dev`) enquanto o item 1 não é feito. Nesse caso ajuste `NEXT_PUBLIC_SITE_URL` em `wrangler.jsonc` e `.env.production` para esse endereço e faça novo deploy.

## Alterar o catálogo (produtos, preços, fotos)

1. Edite `packages/shared/catalog/data.ts` e/ou as pastas `apps/loja/public/images/id-N/`.
2. Se mexeu em fotos: `npm run images:process` (tira a moldura, enquadra em 4:5, metadados neutros; lê `images-originais/`) e depois `npm run images:manifest` (regenera `packages/shared/catalog/images.json`).
3. Gere a migration do catálogo: `cd apps/loja && npx tsx scripts/generate-seed-sql.ts atualiza_catalogo`.
4. Teste local: `npm run db:migrate:deploy -w apps/loja` e `npm run dev`.
5. Publique: `git push` em `master`; o workflow aplica a migration e publica o Worker novo.

Nunca edite uma migration já aplicada: crie outra. O SQL é idempotente (upsert por slug, ids `prod_<slug>`/`cat_<slug>`) e desativa produtos removidos.

## Alterar o schema (tabelas)

1. Edite `apps/loja/prisma/schema.prisma` e rode `npx prisma generate` (dentro de `apps/loja`).
2. Gere o SQL da diferença:
   ```bash
   git show HEAD:apps/loja/prisma/schema.prisma > /tmp/old.prisma
   npx prisma migrate diff --from-schema-datamodel /tmp/old.prisma --to-schema-datamodel prisma/schema.prisma --script
   ```
3. Salve em `apps/loja/prisma/migrations/<AAAAMMDDHHMMSS>_<descricao>/migration.sql`, aplique no dev e publique.

## Variáveis e segredos do Worker

| Nome | Onde | Uso |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_STORE_NAME` | `.env.production` (build) e `wrangler.jsonc` (runtime) | links do cliente, sucesso/cancelamento e webhook do checkout, `metadataBase`, cron |
| `FREE_SHIPPING_THRESHOLD_CENTS`, `DEFAULT_SHIPPING_CENTS`, `DOTFY_MODE`, `DOTFY_SIGNATURE_HEADER` | `wrangler.jsonc` | fretes; `sandbox` até a conta Dotfy existir |
| `DATABASE_URL` | secret | connection string **pooled** do Neon |
| `ADMIN_TOKEN` | secret | senha do painel `/admin` e do reenvio manual do pós-venda |
| `CRON_SECRET` | secret | Bearer que o cron do Worker envia a `/api/postsale/retry` |
| `DOTFY_WEBHOOK_SECRET` | secret | assinatura dos webhooks |
| `DOTFY_API_URL`, `DOTFY_API_KEY`, `DOTFY_CHECKOUT_PATH`, `DOTFY_CHECKOUT_LINK` | secret | só em modo live (ver `docs/DOTFY.md`) |
| `POSTSALE_WEBHOOK_URL`, `POSTSALE_WEBHOOK_SECRET` | secret | pós-venda (ver `docs/POS-VENDA.md`). Vazio = desligado |

`NEXT_PUBLIC_*` entram no build: mude `.env.production` e `wrangler.jsonc` juntos e faça novo deploy.

## Logs e operação

- `npx wrangler tail` (em `apps/loja`) mostra requisições, erros e o log do cron em tempo real; o painel do Worker tem **Logs** e **Metrics** (Observability ligada).
- Rollback: painel do Worker → **Deployments → Rollback**.
- Cron: painel do Worker → **Settings → Triggers** lista as execuções.

## Checklist antes de divulgar

- [ ] `https://pinkgo.operza.com.br` abrindo com cadeado (zona no Cloudflare + Custom Domain), ou `workers.dev` com `NEXT_PUBLIC_SITE_URL` ajustado.
- [ ] Segredos do Worker definidos; `wrangler tail` sem erros de Prisma.
- [ ] Compra de teste em sandbox até `/pedido/[id]` pago; pós-venda entregue (ou desligado de propósito).
- [ ] `/admin` só com o token; `/admin` e `/pedido` com `X-Robots-Tag: noindex`.
- [ ] Webhook da Dotfy (quando a conta existir) apontando para `https://pinkgo.operza.com.br/api/webhooks/dotfy`.
