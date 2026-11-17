# Publicação: app única na Vercel + banco no Neon + domínio na GoDaddy

Desenho e decisões: `docs/superpowers/specs/2026-11-17-vercel-app-unica-design.md`.

## Arquitetura em produção

| Peça | Onde | O quê |
|---|---|---|
| **App** (`apps/loja`) | Vercel (projeto Next.js, Root Directory `apps/loja`) | tudo: catálogo (estático, gerado no build), carrinho, `/checkout`, `/pedido`, `/admin`, `/api/*`, webhooks da Dotfy, pós-venda, fotos (`/images`) |
| **Banco** | Neon Postgres (integração da Vercel ou conta própria) | migrations Prisma em `apps/loja/prisma/migrations/`, aplicadas no `buildCommand` (`vercel.json`) |
| **Cron** | Vercel Cron Jobs (`apps/loja/vercel.json`) | `GET /api/postsale/retry` a cada 15 min, autenticado pelo `CRON_SECRET` |
| **DNS** | GoDaddy | registro `A` da raiz e `CNAME` do `www` apontando para a Vercel (valores na tela de domínios do projeto) |

O catálogo (nomes, preços, fotos) vive em `packages/shared/catalog`: as páginas de catálogo são geradas no build a partir dele e o banco recebe o mesmo conteúdo via migration SQL gerada. Estoque e preço **reais** são conferidos no navegador em `GET /api/catalogo/disponibilidade`, e o checkout sempre recalcula tudo pelo banco.

> **Plano da Vercel.** O plano Hobby é só para uso pessoal, não comercial. Uma loja precisa do **Pro**. O Hobby também limita Cron Jobs a 1 execução por dia (o reenvio do pós-venda ficaria diário).

## Desenvolvimento local

```bash
docker run -d --name pinkgo-pg -e POSTGRES_USER=pinkgo -e POSTGRES_PASSWORD=pinkgo -e POSTGRES_DB=pinkgo_dev -p 5433:5432 postgres:17-alpine
cp apps/loja/.env.example apps/loja/.env   # DATABASE_URL já aponta para o Docker acima
npm install
npm run db:migrate:deploy -w apps/loja      # tabelas + catálogo
npm run dev                                 # http://localhost:3002
```

Admin em `/admin` com o `ADMIN_TOKEN` do `.env`. Sem conta Dotfy o checkout roda em **modo sandbox**.
Checagens: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Primeiro deploy

1. `vercel login` (conta do dono da loja) e, na raiz do repositório, `vercel link` escolhendo **Root Directory = `apps/loja`**. A Vercel detecta o workspace npm e instala as dependências na raiz.
2. Banco: **Storage → Neon** no painel do projeto (ou `vercel integration add neon`). A integração cria `DATABASE_URL` sozinha. Use a connection string **pooled**.
3. Variáveis (tabela abaixo): `vercel env add NOME production` ou pelo painel. Gere `ADMIN_TOKEN` e `CRON_SECRET` aleatórios (`openssl rand -hex 32`).
4. `vercel --prod` (ou `git push` com a integração GitHub ligada). O build roda `prisma migrate deploy` e depois `next build`.
5. Smoke no domínio `*.vercel.app`: home com fotos, produto → adicionar → `/checkout` com carrinho, pagamento sandbox até `/pedido/[id]`, `/admin/login`.
6. Domínio (abaixo). Depois, atualize `NEXT_PUBLIC_SITE_URL` para o domínio final e faça novo deploy (`NEXT_PUBLIC_*` entra no build).

## Domínio comprado na GoDaddy

1. Vercel: **Settings → Domains** do projeto, adicione `seudominio.com.br` e `www.seudominio.com.br`. Escolha qual redireciona para qual (recomendado: raiz → `www`, 308). A tela mostra os registros esperados.
2. GoDaddy: **DNS → Registros**. Crie/edite:
   - `A` · nome `@` · valor que a Vercel mostrar (hoje `76.76.21.21`) · TTL padrão
   - `CNAME` · nome `www` · valor `cname.vercel-dns.com`
   Apague registros `A`/`CNAME` antigos de `@` e `www` (a GoDaddy cria um "parked" por padrão).
3. Aguarde a Vercel marcar os dois como válidos (minutos a algumas horas). O certificado TLS é automático.
4. Alternativa: trocar os nameservers da GoDaddy pelos da Vercel (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`). Só faça isso se o domínio não tiver e-mail ou outros serviços que dependam do DNS da GoDaddy.

## Alterar o catálogo (produtos, preços, fotos)

1. Edite `packages/shared/catalog/data.ts` e/ou as pastas `apps/loja/public/images/id-N/`.
2. Se mexeu em fotos: `npm run images:process` (tira a moldura, enquadra em 4:5, metadados neutros; lê `images-originais/`) e depois `npm run images:manifest` (regenera `packages/shared/catalog/images.json`).
3. Gere a migration do catálogo: `cd apps/loja && npx tsx scripts/generate-seed-sql.ts atualiza_catalogo`.
4. Teste local: `npm run db:migrate:deploy -w apps/loja` e `npm run dev`.
5. Publique: um único deploy aplica a migration e gera as páginas novas.

Nunca edite uma migration já aplicada: crie outra. O SQL é idempotente (upsert por slug, ids `prod_<slug>`/`cat_<slug>`) e desativa produtos removidos.

## Alterar o schema (tabelas)

1. Edite `apps/loja/prisma/schema.prisma` e rode `npx prisma generate` (dentro de `apps/loja`).
2. Gere o SQL da diferença:
   ```bash
   git show HEAD:apps/loja/prisma/schema.prisma > /tmp/old.prisma
   npx prisma migrate diff --from-schema-datamodel /tmp/old.prisma --to-schema-datamodel prisma/schema.prisma --script
   ```
3. Salve em `apps/loja/prisma/migrations/<AAAAMMDDHHMMSS>_<descricao>/migration.sql`, aplique no dev e publique.

## Variáveis de ambiente (projeto na Vercel)

| Nome | Uso |
|---|---|
| `DATABASE_URL` | connection string **pooled** do Neon (`...-pooler...neon.tech/...?sslmode=require`); criada pela integração |
| `NEXT_PUBLIC_SITE_URL` | `https://www.seudominio.com.br` (links do cliente, sucesso/cancelamento e webhook do checkout, `metadataBase`) |
| `NEXT_PUBLIC_STORE_NAME` | `PinkGo` |
| `FREE_SHIPPING_THRESHOLD_CENTS`, `DEFAULT_SHIPPING_CENTS` | regras de frete |
| `ADMIN_TOKEN` | senha do painel `/admin` e do reenvio manual do pós-venda |
| `CRON_SECRET` | a Vercel envia `Authorization: Bearer <CRON_SECRET>` nos Cron Jobs; sem ele o cron recebe 200 com uma dica e não reenvia nada |
| `DOTFY_MODE` | `sandbox` até a conta Dotfy existir, depois `live` |
| `DOTFY_WEBHOOK_SECRET`, `DOTFY_SIGNATURE_HEADER` | assinatura dos webhooks |
| `DOTFY_API_URL`, `DOTFY_API_KEY`, `DOTFY_CHECKOUT_PATH`, `DOTFY_CHECKOUT_LINK` | só em modo live (ver `docs/DOTFY.md`) |
| `POSTSALE_WEBHOOK_URL`, `POSTSALE_WEBHOOK_SECRET` | pós-venda (ver `docs/POS-VENDA.md`). Vazio = desligado |

`NEXT_PUBLIC_*` entram no build: mude e faça novo deploy. Marque `DOTFY_*`, `ADMIN_TOKEN`, `CRON_SECRET` e `POSTSALE_WEBHOOK_SECRET` como *Sensitive*.

## Logs e operação

- `vercel logs <deployment-url>` ou painel **Logs** do projeto (funções, cron, build).
- Cron: painel **Settings → Cron Jobs** mostra as últimas execuções de `/api/postsale/retry`.
- Rollback: **Deployments → Promote to Production** em um deploy anterior.

## Checklist antes de divulgar

- [ ] Plano Pro ativo na conta da Vercel.
- [ ] Domínio válido na Vercel, raiz redirecionando para `www`, `https://` abrindo sem aviso.
- [ ] `NEXT_PUBLIC_SITE_URL` com o domínio final e deploy refeito depois disso.
- [ ] Compra de teste em sandbox até `/pedido/[id]` pago; pós-venda entregue (ou desligado de propósito).
- [ ] `/admin` só com o token; `/admin` e `/pedido` com `X-Robots-Tag: noindex`.
- [ ] Webhook da Dotfy (quando a conta existir) apontando para `https://www.seudominio.com.br/api/webhooks/dotfy`.
