# Publicação: vitrine no Cloudflare + loja no Render (gratuito) + banco no Neon (gratuito)

Domínio: `https://www.we-pink-rosa.com.br` (um só domínio para tudo; a raiz redireciona para `www`).
Desenho e decisões: `docs/superpowers/specs/2026-11-13-cloudflare-railway-split-design.md`.

## Arquitetura em produção

| Peça | Onde | O quê |
|---|---|---|
| **Vitrine** (`apps/vitrine`) | Cloudflare Worker + Static Assets | home, categorias, produto, listagem, busca, ajuda, carrinho, 404 e as fotos (`/images`). Export estático do Next (`out/`). |
| **Loja** (`apps/loja`) | Render (Web Service, plano Free) | `/checkout`, `/pedido`, `/admin`, `/api/*`, webhooks da Dotfy, pós-venda. Assets em `/loja-assets/_next/*`. |
| **Banco** | Neon Postgres (plano Free, 0,5 GB) | migrations Prisma em `apps/loja/prisma/migrations/` aplicadas no fim do build do Render |
| **Roteamento** | Worker (`apps/vitrine/worker/`) | encaminha `/checkout`, `/pedido`, `/admin`, `/api`, `/loja-assets` para `LOJA_ORIGIN`; o resto é asset estático. Um cron do Worker (a cada 10 min) mantém a loja acordada, porque o Render Free dorme após 15 min sem acesso |
| **DNS** | Cloudflare (nameservers trocados no registro.br) | Worker Custom Domain em `www`; Redirect Rule da raiz para `www` |

O catálogo (nomes, preços, fotos) vive em `packages/shared/catalog` e alimenta os dois lados: a vitrine no build e o banco via migration SQL gerada. Estoque e preço **reais** são conferidos pela vitrine no navegador em `GET /api/catalogo/disponibilidade`, e o checkout sempre recalcula tudo pelo banco.

## Desenvolvimento local

```bash
# Postgres local (uma vez)
docker run -d --name pinkgo-pg -e POSTGRES_USER=pinkgo -e POSTGRES_PASSWORD=pinkgo -e POSTGRES_DB=pinkgo_dev -p 5433:5432 postgres:17-alpine
cp apps/loja/.env.example apps/loja/.env          # DATABASE_URL já aponta para o container
cp apps/vitrine/.env.example apps/vitrine/.env
npm install
npm run db:migrate:deploy -w apps/loja           # cria tabelas e carrega o catálogo

npm run dev        # loja em 3002 + vitrine em 3004 (concurrently)
```

Navegue em **http://localhost:3004**: a vitrine em dev reescreve `/checkout`, `/pedido`, `/admin`, `/api` e `/loja-assets` para a loja em 3002, imitando o Worker. Admin: `http://localhost:3004/admin` (token = `ADMIN_TOKEN` do `.env`).

Para testar o Worker de verdade (`wrangler dev`, porta 8787), a loja precisa estar em modo produção, porque o cliente de HMR do `next dev` não atravessa o proxy:

```bash
npm run build:loja && (cd apps/loja && npx next start -p 3002)
npm run build:vitrine && npm run cf:dev -w apps/vitrine      # http://localhost:8787
```

`apps/vitrine/.dev.vars` (copie de `.dev.vars.example`) define `LOJA_ORIGIN=http://localhost:3002`.

Checagens: `npm run typecheck`, `npm run lint`, `npm test` (raiz; roda em todos os workspaces).

## Publicar uma nova versão

Ordem: **banco/loja primeiro, vitrine depois** (a vitrine só mostra o que a loja já sabe servir).

```bash
git add -A && git commit -m "..."
git push                                   # o Render faz o deploy da branch master sozinho (render.yaml); o build aplica as migrations
npm run cf:deploy -w apps/vitrine          # next build (export) + wrangler deploy
```

Acompanhe o Render em dashboard.render.com → pinkgo-loja → Logs. O Worker aparece em `npx wrangler deployments list` (dentro de `apps/vitrine`).

## Alterar o catálogo (produtos, preços, fotos)

1. Edite `packages/shared/catalog/data.ts` e/ou as pastas `apps/vitrine/public/images/id-N/`.
2. Se mexeu em fotos: `npm run images:process` (tira a moldura, enquadra em 4:5, metadados neutros; lê `images-originais/`) e depois `npm run images:manifest` (regenera `packages/shared/catalog/images.json`).
3. Gere a migration do catálogo: `cd apps/loja && npx tsx scripts/generate-seed-sql.ts atualiza_catalogo`.
4. Teste local: `npm run db:migrate:deploy -w apps/loja` e `npm run dev`.
5. Publique na ordem acima: `git push` (Render aplica a migration e sobe a loja) e depois Cloudflare (vitrine nova).

Entre os dois deploys a vitrine antiga já mostra o preço novo pela consulta de disponibilidade. Nunca edite uma migration já aplicada: crie outra. O SQL é idempotente (upsert por slug, ids `prod_<slug>`/`cat_<slug>`) e desativa produtos removidos.

## Alterar o schema (tabelas)

1. Edite `apps/loja/prisma/schema.prisma` e rode `npx prisma generate` (dentro de `apps/loja`).
2. Gere o SQL da diferença:
   ```bash
   git show HEAD:apps/loja/prisma/schema.prisma > /tmp/old.prisma
   npx prisma migrate diff --from-schema-datamodel /tmp/old.prisma --to-schema-datamodel prisma/schema.prisma --script
   ```
3. Salve em `apps/loja/prisma/migrations/<AAAAMMDDHHMMSS>_<descricao>/migration.sql`, aplique no dev e publique.

## Variáveis de ambiente

### Render (serviço `pinkgo-loja`) — `render.yaml` + painel (Environment)

| Nome | Uso |
|---|---|
| `DATABASE_URL` | connection string **pooled** do Neon (`...-pooler...neon.tech/neondb?sslmode=require`), definida no painel do Render |
| `NEXT_PUBLIC_SITE_URL` | `https://www.we-pink-rosa.com.br` (links do cliente, sucesso/cancelamento do checkout) |
| `NEXT_PUBLIC_ASSETS_URL` | `https://www.we-pink-rosa.com.br` (origem das fotos nas páginas da loja) |
| `LOJA_PUBLIC_URL` | `https://pinkgo-loja.onrender.com` (webhook da Dotfy e cron do pós-venda chegam direto aqui) |
| `CANONICAL_HOST` | vazio até o corte de DNS; depois `www.we-pink-rosa.com.br` (requisições sem o segredo do Worker e por outro host recebem 308, exceto webhooks) |
| `PROXY_SECRET` | gerado pelo Render; copie o mesmo valor para o Worker com `npx wrangler secret put PROXY_SECRET` (em `apps/vitrine`). É como a loja sabe que a requisição veio do Cloudflare |
| `NEXT_PUBLIC_STORE_NAME` | `PinkGo` |
| `FREE_SHIPPING_THRESHOLD_CENTS`, `DEFAULT_SHIPPING_CENTS` | regras de frete |
| `ADMIN_TOKEN` | senha do painel `/admin` (o Render gera um valor aleatório; veja em Environment) |
| `DOTFY_MODE` | `sandbox` até a conta Dotfy existir, depois `live` |
| `DOTFY_WEBHOOK_SECRET`, `DOTFY_SIGNATURE_HEADER` | assinatura dos webhooks |
| `DOTFY_API_URL`, `DOTFY_API_KEY`, `DOTFY_CHECKOUT_PATH`, `DOTFY_CHECKOUT_LINK` | só em modo live (ver `docs/DOTFY.md`) |
| `POSTSALE_WEBHOOK_URL`, `POSTSALE_WEBHOOK_SECRET` | pós-venda (ver `docs/POS-VENDA.md`). Vazio = desligado |

`NEXT_PUBLIC_*` entram no build: mude e faça novo deploy.

### Cloudflare (Worker `pinkgo-vitrine`) — `apps/vitrine/wrangler.jsonc`

| Nome | Uso |
|---|---|
| `LOJA_ORIGIN` | `https://pinkgo-loja.onrender.com` |
| `PUBLIC_HOST` | `www.we-pink-rosa.com.br` |
| `PROXY_SECRET` (secret) | mesmo valor do Render; `npx wrangler secret put PROXY_SECRET` |

A vitrine lê `NEXT_PUBLIC_SITE_URL` e `NEXT_PUBLIC_STORE_NAME` de `apps/vitrine/.env` **no build** (local, antes do `wrangler deploy`).

## Domínio e DNS

1. Cloudflare → Add a domain → `we-pink-rosa.com.br` (plano Free) → anotar os dois nameservers.
2. registro.br → DNS → alterar para os nameservers do Cloudflare. (Em 2026-11-13 o domínio estava `inactive`; a troca reativa.)
3. `npm run cf:deploy -w apps/vitrine` cria o registro de `www` sozinho (Workers Custom Domain, HTTPS automático).
4. Redirect Rule (Rules → Redirect Rules → "Redirect from root to www"): `we-pink-rosa.com.br/*` → `https://www.we-pink-rosa.com.br/$1`, 301.
5. Conferir: `curl -sI https://we-pink-rosa.com.br/produtos` → `301` com `location: https://www.we-pink-rosa.com.br/produtos`.

Só depois disso defina `CANONICAL_HOST` no Render, e confira: `curl -sI https://pinkgo-loja.onrender.com/admin` → `308` para o `www`; pelo `www` o admin continua abrindo (o Worker envia o `PROXY_SECRET`).

## Logs e banco

```bash
npx wrangler tail                                # Worker (dentro de apps/vitrine)
# Loja: dashboard.render.com → pinkgo-loja → Logs
# Banco: console.neon.tech → SQL Editor, ou Prisma Studio com a DATABASE_URL do Neon
```

Pedidos, clientes e pós-venda: `/admin` (login com o `ADMIN_TOKEN`).

## Checklist antes de divulgar

- [ ] Conta Dotfy ativa e `DOTFY_MODE=live` (sem isso o checkout é simulado e qualquer visitante "paga" sem cobrança).
- [ ] Webhook `https://pinkgo-loja.onrender.com/api/webhooks/dotfy` cadastrado na Dotfy (domínio do Render, não o `www`).
- [ ] DNS no Cloudflare, `www` com HTTPS, raiz redirecionando, `CANONICAL_HOST` ligado.
- [ ] Teste real de compra com valor baixo e pós-venda recebido pela ferramenta configurada.
