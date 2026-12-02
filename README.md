# PinkGo — loja de cosméticos

Loja online inspirada na WePink: perfumaria, body splash, bath & body, body cream e hair.

Stack: **Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Prisma 6 (Postgres no Neon) · Zustand · Zod · checkout Dotfy · Cloudflare Workers (OpenNext)**.

## Estrutura (monorepo, npm workspaces)

```
apps/loja/         a app inteira: catálogo (estático no build), carrinho, checkout, pedido, admin, APIs,
                   webhooks, pós-venda, Prisma, fotos em public/images → Cloudflare Workers (OpenNext)
packages/shared/   catálogo (dados + manifesto de fotos), carrinho, componentes e tema; scripts de imagem
docs/DEPLOY.md     dev local, publicação no Cloudflare, segredos, domínio
docs/DOTFY.md      pagamento PIX pela Dotfy (API, webhook, sandbox)
docs/POS-VENDA.md  webhook order.paid para n8n/Make/Zapier
```

## Rodando

```bash
docker run -d --name pinkgo-pg -e POSTGRES_USER=pinkgo -e POSTGRES_PASSWORD=pinkgo -e POSTGRES_DB=pinkgo_dev -p 5433:5432 postgres:17-alpine
cp apps/loja/.env.example apps/loja/.env
npm install
npm run db:migrate:deploy -w apps/loja     # tabelas + catálogo
npm run dev                                # http://localhost:3002
```

Admin em `/admin` com o `ADMIN_TOKEN` do `.env`. Sem `DOTFY_API_KEY` o checkout roda em **modo sandbox**.

Checagens: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. Igual à produção (workerd local): `npm run cf:preview` em http://localhost:8788.

## Fluxo de compra

1. Adicionar ao carrinho abre o drawer com **Continuar comprando** e **Finalizar compra** (carrinho em localStorage).
2. `/checkout` valida dados (CPF, CEP com ViaCEP), cria o cliente e o pedido no banco.
3. Cria a cobrança PIX na Dotfy e mostra o QR Code na página do pedido (sandbox sem chave de API).
4. Webhook confirma o pagamento → `Payment` gravado → pedido `PAID` → estoque baixado → pós-venda disparado.
5. `/pedido/[id]` mostra o status; `/pedido/consultar` lista pedidos por e-mail.

## Admin

`/admin`: visão geral, pedidos e pagamentos, clientes e leads (busca, filtros, CSV, status e observações), pós-venda (reenvio e teste).

## Produção

Um Worker do Cloudflare (plano Free, via OpenNext) com Postgres no Neon (Free), deploy pelo GitHub Actions a cada push em `master`, cron do pós-venda no próprio Worker. Passo a passo em `docs/DEPLOY.md`.
