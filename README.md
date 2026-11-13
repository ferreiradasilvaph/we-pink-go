# PinkGo — loja de cosméticos

Loja online inspirada na WePink: perfumaria, body splash, bath & body, body cream e hair.

Stack: **Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Prisma 6 (Postgres) · Zustand · Zod · checkout Dotfy · Cloudflare Workers + Render + Neon**.

## Estrutura (monorepo, npm workspaces)

```
apps/vitrine/      site estático (catálogo): home, categorias, produto, busca, ajuda, carrinho → Cloudflare Worker + Static Assets
  worker/          proxy: /checkout, /pedido, /admin, /api e /loja-assets vão para a loja
apps/loja/         app dinâmico: checkout, pedido, admin, APIs, webhooks, pós-venda, Prisma → Render (free) + Neon
packages/shared/   catálogo (dados + fotos), carrinho, componentes e tema compartilhados
docs/DEPLOY.md     dev local, publicação, variáveis, DNS
docs/DOTFY.md      integração com o checkout Dotfy (sandbox hoje; como ligar a conta real)
docs/POS-VENDA.md  webhook order.paid para n8n/Make/Zapier
```

## Rodando

```bash
docker run -d --name pinkgo-pg -e POSTGRES_USER=pinkgo -e POSTGRES_PASSWORD=pinkgo -e POSTGRES_DB=pinkgo_dev -p 5433:5432 postgres:17-alpine
cp apps/loja/.env.example apps/loja/.env && cp apps/vitrine/.env.example apps/vitrine/.env
npm install
npm run db:migrate:deploy -w apps/loja     # tabelas + catálogo
npm run dev                                # loja :3002 + vitrine :3004
```

Abra **http://localhost:3004** (a vitrine encaminha checkout/pedido/admin/API para a loja). Admin em `/admin` com o `ADMIN_TOKEN` do `.env`. Sem conta Dotfy o checkout roda em **modo sandbox**.

Checagens: `npm run typecheck`, `npm run lint`, `npm test`.

## Fluxo de compra

1. Adicionar ao carrinho abre o drawer com **Continuar comprando** e **Finalizar compra** (o carrinho é localStorage e atravessa da vitrine para a loja porque é o mesmo domínio).
2. `/checkout` valida dados (CPF, CEP com ViaCEP), cria o cliente e o pedido no banco.
3. Redireciona para o checkout Dotfy (sandbox enquanto não houver conta).
4. Webhook confirma o pagamento → `Payment` gravado → pedido `PAID` → estoque baixado → pós-venda disparado.
5. `/pedido/[id]` mostra o status; `/pedido/consultar` lista pedidos por e-mail.

## Admin

`/admin`: visão geral, pedidos e pagamentos, clientes e leads (busca, filtros, CSV, status e observações), pós-venda (reenvio e teste).

## Produção

Vitrine no Cloudflare, loja no Render (free) e Postgres no Neon (free), um único domínio `www.we-pink-rosa.com.br`. Passo a passo em `docs/DEPLOY.md`.
