# PinkGo: app única na Vercel

Data: 2026-11-17 · Status: abordagem aprovada em chat ("pode ir juntando"); este documento registra as decisões.
Substitui `2026-11-13-cloudflare-railway-split-design.md` (vitrine estática no Cloudflare + loja no Render).

## Intenção e porquê

O usuário decidiu hospedar na **Vercel** com um **domínio novo comprado na GoDaddy**. O monorepo foi dividido em
duas apps só porque a hospedagem anterior exigia (estático no Cloudflare, dinâmico num Render Free que dorme).
Na Vercel um único projeto Next.js serve tudo, então a divisão vira custo sem retorno: proxy entre origens,
segredo de proxy, prefixo de assets, dois layouts, duas versões do mesmo formulário, cron keep-alive.

## Objetivos

1. **Uma app Next.js** (`apps/loja`) com catálogo, carrinho, checkout, pedido, admin, APIs e webhooks.
2. Páginas de catálogo continuam **estáticas no build** (SSG) com estoque/preço reais conferidos no navegador
   pela rota de disponibilidade, exatamente como hoje. Checkout, pedido e admin continuam dinâmicos.
3. Banco segue no **Neon**; migrations do Prisma aplicadas no build da Vercel.
4. Visual, catálogo, fluxo de compra, pós-venda e painel admin iguais aos de hoje.
5. Dev local: um comando, uma porta.

## Não-objetivos

- Não redesenhar páginas, não mexer no catálogo, não trocar o adaptador Dotfy.
- Não integrar o Pixel/API de Conversões da Meta (dados enviados pelo usuário em 17/11); tarefa separada.
- Não comprar nem configurar o domínio: o usuário compra na GoDaddy; o DNS entra na etapa de deploy.

## Anti-objetivos

- Carrinho perdido entre catálogo e checkout; preço diferente entre página e checkout.
- Páginas de admin/pedido indexáveis ou com cache.
- Webhook da Dotfy quebrado por alteração do corpo bruto.
- Perder `ADMIN_TOKEN`, `DOTFY_WEBHOOK_SECRET` ou variáveis de pós-venda na troca.

## Restrições

- Vercel: plano **Pro** é exigido para uso comercial (usuário avisado em chat). Node 24 (engines já pede).
- Vercel Cron no Hobby é 1x/dia; no Pro é por minuto. O reenvio do pós-venda usa cron da Vercel.
- Prisma em função serverless: `binaryTargets` precisa incluir `rhel-openssl-3.0.x`.
- Windows: `git mv` de pastas sob `src/` pode falhar com handle do VS Code (copiar + `git rm --cached`).

## Abordagens consideradas

1. **Juntar tudo em `apps/loja`, manter `packages/shared` (escolhida).** Menor churn: a loja já tem Prisma,
   APIs e tooling; só entram as páginas da vitrine e as fotos. O pacote compartilhado continua útil para
   testes puros do catálogo e dos scripts de imagem.
2. **Achatar o repositório** (sem workspaces, tudo na raiz). Mais limpo no papel, mas mexe em todos os imports,
   no `@source` do Tailwind e nos scripts; risco alto num só passo. Pode ser feito depois, se incomodar.
3. **Dois projetos Vercel** (vitrine estática + loja) com rewrites. Preserva a divisão sem motivo; mantém o
   problema de assets e links cruzados. Descartada.

## Decisões

### Estrutura
- `apps/vitrine` é removida. Suas rotas (`/`, `/produtos`, `/busca`, `/carrinho`, `/ajuda`,
  `/categoria/[slug]`, `/produto/[slug]`), componentes (`catalog/`, `availability/`) e `public/images`
  vão para `apps/loja`. O `/` da loja (redirect para a vitrine) some.
- Layout raiz único: sem `force-dynamic` (catálogo estático por padrão), `NewsletterForm` com server action,
  sem `AppProvider`. `NewsletterFormFetch` e `/api/newsletter` saem (não há mais cliente estático).
- Rotas dinâmicas declaram `export const dynamic = "force-dynamic"` elas mesmas: `/checkout`,
  `/checkout/sandbox/[orderId]`, `/pedido/[id]`, `/pedido/consultar`, `/admin/**` (layout do painel e login).
- `AppLink`/`CrossAppLink`/`useAppNavigate`/`AppProvider` viram `next/link` e `useRouter` puros; o
  módulo `app-context` e o teste `app-link.test.ts` saem. `absoluteImage`/`NEXT_PUBLIC_ASSETS_URL` saem.

### Hospedagem
- Removidos: `src/proxy.ts`, `lib/canonical.ts` (+ teste), `assetPrefix`, `serverActions.allowedOrigins`,
  `CANONICAL_HOST`, `PROXY_SECRET`, `LOJA_PUBLIC_URL` (webhook da Dotfy passa a usar `NEXT_PUBLIC_SITE_URL`),
  `render.yaml`, Worker, `wrangler.jsonc`, `cross-env`, `concurrently`, `@cloudflare/workers-types`.
- Mantidos: `headers()` com `X-Robots-Tag: noindex, nofollow` e `Referrer-Policy: no-referrer` em `/admin/*`
  e `/pedido/*`; `images.unoptimized: true` (fotos já são WebP processadas; evita custo do `/_next/image`).
- `apps/loja/vercel.json`: `buildCommand` = `prisma migrate deploy` + `next build`; cron de reenvio do
  pós-venda (`/api/postsale/retry`, a cada 15 min). A rota aceita `Authorization: Bearer CRON_SECRET`
  (cabeçalho que a Vercel envia nos crons) além do `ADMIN_TOKEN`.
- Projeto Vercel com **Root Directory = `apps/loja`**; a Vercel detecta o workspace npm e instala na raiz.
- Redirect apex → www (ou o inverso) é configuração de domínio da Vercel, não código.

### Dev local
- `npm run dev` na raiz = `next dev -p 3002` da app única (3000/3001/3100 são de outros serviços).

### Docs
- `docs/DEPLOY.md` reescrito para Vercel + Neon + DNS na GoDaddy; `README.md` e `AGENTS.md` atualizados;
  `docs/POS-VENDA.md` e `docs/DOTFY.md` perdem o host do Render.

## O que fica para o construtor
- Ordem das movimentações para não quebrar o build no meio; uso de `git mv` vs cópia no Windows.
- Se `/admin/login` precisa de `force-dynamic` (decisão: sim, por consistência; nada de admin é estático).

## Verificações
- `npm run typecheck`, `npm run lint`, `npm test`, `next build` da app única verdes; o build lista as
  páginas de catálogo como estáticas (○/●) e checkout/pedido/admin como dinâmicas (ƒ).
- No navegador: home com fotos, produto → adicionar → `/checkout` com carrinho preenchido; `/admin/login`
  e painel; nenhum 404 de `_next/static`.

## Adendo (2026-11-17, mesmo dia): hospedagem no Render Free em vez da Vercel

O usuário informou que não tem condições de pagar o plano Pro da Vercel, exigido para uso comercial.
Entre as opções gratuitas apresentadas (Render Free + Neon; Cloudflare Workers com OpenNext; Vercel Hobby
contra os termos), escolheu **Render Free + Neon** (aprovado em chat). A junção das apps continua valendo
integralmente; muda só a casca de hospedagem:

- `render.yaml` recriado para a app única (serviço `pinkgo`, branch `master`, migrations no fim do build).
- `apps/loja/vercel.json` removido; projeto `pinkgo` na Vercel apagado; Prisma volta a `binaryTargets = ["native"]`.
- Keep-alive do Render Free e reenvio do pós-venda num único job do cron-job.org (`GET /api/postsale/retry`
  com `Bearer CRON_SECRET`, a cada 10 min). A rota já aceita `CRON_SECRET` além de `ADMIN_TOKEN`.
- Domínio: subdomínio na GoDaddy (registro A `pinkgo` → `216.24.57.1`, feito pelo usuário em 17/11) e
  cadastro do mesmo nome em Custom Domains do serviço.

## Adendo 2 (2026-11-17, mais tarde): Cloudflare Workers em vez do Render

O Render passou a exigir cartão de crédito para criar qualquer serviço, mesmo no Free; o usuário não tem cartão
nem orçamento. Opções sem cartão e sem mensalidade apresentadas: Cloudflare Workers (OpenNext) e Vercel Hobby
(viola os termos). Escolhido **Cloudflare Workers + Neon** (aprovado em chat).

- `@opennextjs/cloudflare` 1.20.17 (suporta Next ≥ 16.4.5); `wrangler.jsonc` com `nodejs_compat`,
  Static Assets e `static-assets-incremental-cache` (sem R2/KV/D1: só há SSG e force-dynamic).
- Prisma 6.19 com `driverAdapters` + `@prisma/adapter-pg` (driver `pg` por TCP); cliente sem `output`
  e `serverExternalPackages` para o OpenNext aplicar o patch do engine WASM (o workerd rejeita
  `WebAssembly.Module(bytes)`: "Wasm code generation disallowed by embedder"). Cliente por requisição no
  workerd (`react.cache` + `maxUses: 1`), singleton no Node; `prisma` continua um objeto importável (Proxy).
- `worker.ts` customizado: fetch do OpenNext + `scheduled` que chama `/api/postsale/retry` com `CRON_SECRET`.
- Deploy pelo GitHub Actions (`deploy.yml`): checagens → `prisma migrate deploy` → `opennextjs-cloudflare deploy`.
- Medições locais: bundle 9,3 MiB (2,4 MiB gzip); todas as rotas 200 no workerd, Prisma OK via Docker.
- Domínio: `operza.com.br` está nos nameservers da GoDaddy; Custom Domain do Worker exige a zona no
  Cloudflare. Decisão pendente do usuário: mover o DNS para o Cloudflare ou usar `workers.dev`.
