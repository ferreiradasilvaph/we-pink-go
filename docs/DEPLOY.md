# Publicação: app única no Render (Free) + banco no Neon + subdomínio na GoDaddy

Desenho e decisões: `docs/superpowers/specs/2026-11-17-vercel-app-unica-design.md` (a junção das apps) e o adendo
no fim dele (troca da Vercel pelo Render Free, por custo).

## Arquitetura em produção

| Peça | Onde | O quê |
|---|---|---|
| **App** (`apps/loja`) | Render Web Service, plano Free (`render.yaml`) | tudo: catálogo (estático, gerado no build), carrinho, `/checkout`, `/pedido`, `/admin`, `/api/*`, webhooks da Dotfy, pós-venda, fotos (`/images`) |
| **Banco** | Neon Postgres (plano Free) | migrations Prisma em `apps/loja/prisma/migrations/`, aplicadas no fim do build do Render |
| **Cron** | cron-job.org (gratuito) | `GET /api/postsale/retry` a cada 10 min com `Authorization: Bearer <CRON_SECRET>`: reenvia pós-venda pendente **e** mantém o serviço acordado |
| **DNS** | GoDaddy | registro `A` do subdomínio apontando para `216.24.57.1` (IP fixo do Render); o domínio também é cadastrado no Render para o certificado |

O catálogo (nomes, preços, fotos) vive em `packages/shared/catalog`: as páginas de catálogo são geradas no build a partir dele e o banco recebe o mesmo conteúdo via migration SQL gerada. Estoque e preço **reais** são conferidos no navegador em `GET /api/catalogo/disponibilidade`, e o checkout sempre recalcula tudo pelo banco.

> **Render Free.** O serviço dorme após 15 min sem acesso e leva ~30 s para acordar; por isso o cron a cada 10 min. A cota é de 750 h/mês por conta, e um serviço ligado o mês inteiro usa no máximo 744 h. O plano aceita uso comercial.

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

1. **Neon**: no painel (console.neon.tech), copie a connection string **pooled** do banco (`...-pooler...neon.tech/neondb?sslmode=require`). Se a conta da época anterior ainda existir, o banco e os dados já estão lá.
2. **Render**: Dashboard → **New → Blueprint**, conecte o repositório GitHub `ferreiradasilvaph/we-pink-go` (branch `master`). O Render lê `render.yaml` e cria o serviço `pinkgo`. Na tela de variáveis, preencha `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL` (`https://pinkgo.operza.com.br`) e `DOTFY_MODE=sandbox`. `ADMIN_TOKEN`, `CRON_SECRET` e `DOTFY_WEBHOOK_SECRET` são gerados pelo Render (veja em Environment).
3. O build roda `npm ci`, `next build` e `prisma migrate deploy`. Acompanhe em **Logs**; o serviço fica em `https://pinkgo.onrender.com` (ou `pinkgo-xxxx.onrender.com`).
4. Smoke nesse endereço: home com fotos, produto → adicionar → `/checkout` com carrinho, pagamento sandbox até `/pedido/[id]`, `/admin/login`.
5. **Domínio**: no serviço, **Settings → Custom Domains → Add**, digite `pinkgo.operza.com.br`. Como o DNS já aponta para `216.24.57.1`, o Render valida e emite o certificado em minutos.
6. **Cron**: em cron-job.org crie um job `GET https://pinkgo.operza.com.br/api/postsale/retry`, a cada 10 min, com o header `Authorization: Bearer <CRON_SECRET>` (valor em Environment no Render). Sem o header a rota responde 200 com uma dica e não reenvia nada, mas o ping ainda acorda o serviço.

## Subdomínio na GoDaddy

Já feito em 2026-11-17: registro **A**, nome `pinkgo`, valor `216.24.57.1`, TTL 1/2 hora. (Para subdomínios o Render também aceita `CNAME` → `pinkgo.onrender.com`; os dois funcionam.) Nada na raiz do domínio precisa mudar.

## Alterar o catálogo (produtos, preços, fotos)

1. Edite `packages/shared/catalog/data.ts` e/ou as pastas `apps/loja/public/images/id-N/`.
2. Se mexeu em fotos: `npm run images:process` (tira a moldura, enquadra em 4:5, metadados neutros; lê `images-originais/`) e depois `npm run images:manifest` (regenera `packages/shared/catalog/images.json`).
3. Gere a migration do catálogo: `cd apps/loja && npx tsx scripts/generate-seed-sql.ts atualiza_catalogo`.
4. Teste local: `npm run db:migrate:deploy -w apps/loja` e `npm run dev`.
5. Publique: `git push` em `master`; um único deploy aplica a migration e gera as páginas novas.

Nunca edite uma migration já aplicada: crie outra. O SQL é idempotente (upsert por slug, ids `prod_<slug>`/`cat_<slug>`) e desativa produtos removidos.

## Alterar o schema (tabelas)

1. Edite `apps/loja/prisma/schema.prisma` e rode `npx prisma generate` (dentro de `apps/loja`).
2. Gere o SQL da diferença:
   ```bash
   git show HEAD:apps/loja/prisma/schema.prisma > /tmp/old.prisma
   npx prisma migrate diff --from-schema-datamodel /tmp/old.prisma --to-schema-datamodel prisma/schema.prisma --script
   ```
3. Salve em `apps/loja/prisma/migrations/<AAAAMMDDHHMMSS>_<descricao>/migration.sql`, aplique no dev e publique.

## Variáveis de ambiente (serviço `pinkgo` no Render)

| Nome | Uso |
|---|---|
| `DATABASE_URL` | connection string **pooled** do Neon; definida no painel |
| `NEXT_PUBLIC_SITE_URL` | `https://pinkgo.operza.com.br` (links do cliente, sucesso/cancelamento e webhook do checkout, `metadataBase`). Entra no build |
| `NEXT_PUBLIC_STORE_NAME` | `PinkGo` |
| `FREE_SHIPPING_THRESHOLD_CENTS`, `DEFAULT_SHIPPING_CENTS` | regras de frete |
| `ADMIN_TOKEN` | senha do painel `/admin` e do reenvio manual do pós-venda (gerado pelo Render) |
| `CRON_SECRET` | Bearer do job do cron-job.org em `/api/postsale/retry` (gerado pelo Render) |
| `DOTFY_MODE` | `sandbox` até a conta Dotfy existir, depois `live` |
| `DOTFY_WEBHOOK_SECRET`, `DOTFY_SIGNATURE_HEADER` | assinatura dos webhooks |
| `DOTFY_API_URL`, `DOTFY_API_KEY`, `DOTFY_CHECKOUT_PATH`, `DOTFY_CHECKOUT_LINK` | só em modo live (ver `docs/DOTFY.md`) |
| `POSTSALE_WEBHOOK_URL`, `POSTSALE_WEBHOOK_SECRET` | pós-venda (ver `docs/POS-VENDA.md`). Vazio = desligado |

`NEXT_PUBLIC_*` entram no build: mude e faça novo deploy (**Manual Deploy → Clear build cache & deploy**).

## Logs e operação

- **Logs** do serviço no painel do Render (build e runtime). Deploy automático a cada push em `master`.
- Rollback: **Events → Rollback** para um deploy anterior.
- cron-job.org mostra o histórico de execuções do job (status HTTP de cada chamada).

## Checklist antes de divulgar

- [ ] Subdomínio válido no Render (cadeado verde), `https://` abrindo sem aviso.
- [ ] `NEXT_PUBLIC_SITE_URL` com o subdomínio final e deploy refeito depois disso.
- [ ] Job do cron-job.org ativo e respondendo 200.
- [ ] Compra de teste em sandbox até `/pedido/[id]` pago; pós-venda entregue (ou desligado de propósito).
- [ ] `/admin` só com o token; `/admin` e `/pedido` com `X-Robots-Tag: noindex`.
- [ ] Webhook da Dotfy (quando a conta existir) apontando para `https://pinkgo.operza.com.br/api/webhooks/dotfy`.
