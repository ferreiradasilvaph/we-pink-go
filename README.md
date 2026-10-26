# PinkGo — loja de cosméticos

Loja online inspirada na WePink: perfumaria, body splash, bath & body, body cream, skincare, hair, roll-on, wehot e kits.

Stack: **Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Prisma 6 (SQLite em dev) · Zustand · Zod · checkout Dotfy**.

## Rodando

```bash
npm install
npm run db:push     # cria o banco SQLite (prisma/dev.db)
npm run db:seed     # popula categorias e ~50 produtos
npm run dev         # http://localhost:3000
```

Variáveis em `.env` (copie de `.env.example`). Tudo já funciona sem conta Dotfy: o checkout roda em **modo sandbox**.

## Mapa do projeto

```
prisma/schema.prisma        modelos: Category, Product, Order, OrderItem, Payment, WebhookEvent
prisma/data/catalog.ts      catálogo (descrições, preços, notas olfativas)
prisma/seed.ts              seed idempotente (upsert por slug)
public/images/              fotos dos produtos: /images/<slug>.jpg  (veja o README lá dentro)
src/lib/dotfy.ts            adaptador do checkout Dotfy (sandbox | link | API) + assinatura de webhook
src/lib/orders.ts           criação de pedido, processamento de webhook, baixa de estoque
src/lib/catalog.ts          consultas de catálogo (busca, filtros, ordenação)
src/store/cart.ts           carrinho (Zustand + localStorage)
src/app/                    páginas: home, /produtos, /categoria/[slug], /produto/[slug], /busca,
                            /carrinho, /checkout, /checkout/sandbox/[orderId], /pedido/[id],
                            /pedido/consultar, /admin/pedidos, /ajuda
src/app/api/webhooks/dotfy  endpoint que recebe os eventos de pagamento
docs/DOTFY.md               como ligar a conta Dotfy real
prompts/                    próximos prompts em .md
```

## Fluxo de compra

1. Adicionar ao carrinho abre o drawer com **Continuar comprando** e **Finalizar compra**.
2. `/checkout` valida dados (CPF, CEP com autopreenchimento via ViaCEP) e cria o pedido no banco.
3. Redireciona para o checkout Dotfy (sandbox enquanto não houver conta).
4. Webhook confirma o pagamento → `Payment` gravado → pedido `PAID` → estoque baixado.
5. `/pedido/[id]` mostra status em tempo real; `/pedido/consultar` lista pedidos por e-mail.

## Admin

`/admin/pedidos?token=ADMIN_TOKEN` mostra pedidos, pagamentos (método, parcelas, taxa, líquido) e o log de webhooks.
`npm run db:studio` abre o Prisma Studio.

## Produção

Troque o `provider` em `prisma/schema.prisma` para `postgresql`, ajuste `DATABASE_URL` e rode `npx prisma migrate deploy`.
