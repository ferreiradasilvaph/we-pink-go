# PinkGo: vitrine estática no Cloudflare + loja dinâmica no Railway

Data: 2026-11-13 · Status: aprovado pelo usuário em chat (2026-11-13)
Substitui: `2026-10-30-railway-migration-design.md` (que levava o site inteiro para o Railway). O que aquele desenho decidiu sobre banco, migrations, dev local e cópia de dados continua valendo e é referenciado aqui.

## Intenção e porquê

O usuário quer o **front end hospedado no Cloudflare** e **banco e rotas de pagamento no Railway**, mantendo a loja em `www.we-pink-rosa.com.br` como um site só. Ele escolheu, entre as alternativas apresentadas, a de **um domínio único com o Cloudflare roteando** os caminhos dinâmicos para o Railway (opção 1, escolhida em chat em 2026-11-13). O motivo declarado é a divisão front/back; o custo e a confiabilidade da vitrine deixarem de depender de um servidor Node vêm de brinde.

Hoje a loja é um único app Next.js 16 em que quase toda página lê o Postgres na hora de renderizar (layout com `force-dynamic`). Está na Netlify com deploys de produção pausados e selo da Netlify injetado. **Em 2026-11-13 a loja está fora do ar**: o domínio `we-pink-rosa.com.br` consta como `inactive` no registro.br (DNS não publicado desde 2026-11-11) e `we-pink-rosa.netlify.app` responde 503. A migração também é a forma de voltar ao ar.

## Objetivos

1. Vitrine (home, categorias, produto, listagem, busca, ajuda, carrinho, 404) servida como **arquivos estáticos pelo Cloudflare**, sem servidor e sem banco em tempo de requisição.
2. Tudo que precisa de servidor ou banco (checkout, página do pedido, consulta de pedido, sandbox, admin, APIs, webhooks da Dotfy, pós-venda) rodando no **Railway** com o Postgres do Railway.
3. **Um domínio** (`www.we-pink-rosa.com.br`) para o cliente: o carrinho (localStorage) atravessa da vitrine ao checkout; o cookie do admin funciona; links internos não mudam.
4. `we-pink-rosa.com.br` (raiz) redireciona para `www` de forma durável.
5. Publicar continua sendo poucos comandos; dev local sem `netlify dev`.
6. Visual, catálogo, fluxo de compra, pós-venda e painel admin **iguais aos de hoje**.

## Não-objetivos

- Não redesenhar páginas nem mexer no catálogo.
- Não trocar o adaptador Dotfy (continua sandbox até o usuário configurar a conta; o projeto `Documents\dotfy-gateway-dev` será consultado nessa hora, em outro trabalho).
- Não fazer a blindagem de segurança pedida pelo usuário ("scripts de segurança, criativo ao extremo"): é um projeto próprio, logo depois deste, e vai se apoiar no que esta arquitetura habilita (WAF, rate limiting e Access do Cloudflare). Esta migração inclui só o básico que já existe (cabeçalhos de privacidade do admin e do pedido).
- Não apagar o site da Netlify antes do corte de DNS.

## Anti-objetivos (falha mesmo funcionando)

- Carrinho perdido ao ir da vitrine para o checkout.
- Página de produto dizendo "disponível" para algo esgotado sem nenhum aviso, ou preço diferente entre vitrine e checkout.
- Links `_next/static` de um app resolvendo no outro (chunks 404, páginas quebradas).
- Perder pedidos, clientes, `ADMIN_TOKEN`, `DOTFY_WEBHOOK_SECRET` ou as variáveis de pós-venda na troca.
- Dois caminhos de migration coexistindo (SQL da Netlify + Prisma).

## Restrições

- **DNS vai para o Cloudflare.** Rotas de Worker e domínio customizado só funcionam com a zona `we-pink-rosa.com.br` no Cloudflare. O usuário **confirmou em 2026-11-13** que troca os nameservers no registro.br (revertendo a recusa de 30/10). O domínio **não tem e-mail nem outros serviços** (confirmado pelo usuário): a zona nova só precisa dos registros do site.
- **Contas**: Cloudflare e Railway na conta do usuário; ele executa `! railway login` e `! npx wrangler login` quando solicitado (confirmado).
- Next.js com `output: "export"` não aceita server actions, rotas dinâmicas sem `generateStaticParams`, `searchParams` em server components nem otimização de imagem no servidor. A vitrine precisa respeitar isso.
- Os dois apps Next emitem assets em `/_next/static/...`. No mesmo domínio isso colide; precisa de prefixo distinto para o app do Railway.
- Railway identifica o serviço pelo `Host`; o proxy no Worker precisa chamar o domínio do serviço no Railway (`*.up.railway.app` ou um domínio customizado do Railway), não o `www`.
- Plano Free do Cloudflare Workers: 100 mil requisições/dia (inclui assets estáticos servidos pelo Worker). Suficiente para a loja hoje; monitorar.
- CLIs disponíveis na máquina: `railway` 5.57.2 e `wrangler` 4.132 (via npx). `railway login` e `wrangler login` são interativos: o usuário roda `! railway login` / `! npx wrangler login` quando pedido.
- Sem `pg_dump`/`psql` local; cópia de dados em Node/Prisma (como no desenho de 30/10).
- Migrations atuais em `netlify/database/migrations/` (4 pastas: schema, catálogo, outbound_webhooks, customers). Formato já é o do Prisma.
- `NEXT_PUBLIC_*` entram no build de cada app: precisam existir antes do primeiro build em cada plataforma.
- Custo: Railway Hobby (US$ 5/mês com US$ 5 inclusos); Cloudflare Free.

## Abordagens consideradas

1. **Um domínio, Cloudflare roteando (escolhida).** Worker do Cloudflare serve a vitrine estática (Workers Static Assets) e encaminha `/checkout`, `/pedido`, `/admin`, `/api` e os assets do app dinâmico para o Railway. Mesma origem para o navegador: carrinho e cookies funcionam. Custo: dividir o código em dois apps e levar busca/ordenação para o navegador.
2. **Dois domínios.** `www` estático no Cloudflare Pages e `loja.we-pink-rosa.com.br` no Railway, sem roteamento. Mais simples de montar, mas o carrinho não atravessa origens sem passar dados por URL/cookie de domínio pai, e o cliente vê o endereço mudar. Rejeitada pelo usuário.
3. **Cloudflare só como DNS/CDN na frente do Railway** (site inteiro no Railway, cache de estáticos no Cloudflare). Zero refatoração e quase o mesmo ganho de velocidade, mas a vitrine continua dependendo do servidor Node, o que contraria o pedido de front estático. Apresentada; não escolhida.

## Decisões de arquitetura (como)

### Repositório: monorepo com npm workspaces

```
apps/vitrine/   Next 16, output: "export"  → Cloudflare Worker + Static Assets
apps/loja/      Next 16, servidor           → Railway (é o app atual, menos as páginas da vitrine)
packages/shared/ catálogo (dados + manifesto de fotos), money, store do carrinho, tipos,
                 componentes de UI compartilhados (Header, Footer, ProductCard, PriceTag, carrinho...)
```

- Prisma (schema, migrations, client) vive em `apps/loja`. A vitrine **não** tem Prisma.
- `packages/shared/catalog` passa a ser a fonte do catálogo para a vitrine: `prisma/data/catalog.ts` (movido para o pacote) + um `images.json` gerado por script a partir de `public/images/<folder>/` (mesma lógica do `galleryFor` do seed). O seed/migration do banco continua lendo do mesmo lugar, então vitrine e banco nunca divergem em nome, preço ou fotos.
- Fotos (`public/images`, 2,8 MB) ficam em `apps/vitrine/public` e são servidas pelo Cloudflare. O app do Railway referencia as mesmas URLs (`/images/...`), que resolvem no Cloudflare porque o domínio é o mesmo.
- Tailwind 4 em cada app com `@source "../../packages/shared"` para enxergar as classes dos componentes compartilhados.

### Divisão de rotas

| Caminho | Onde roda | Observação |
|---|---|---|
| `/`, `/produtos`, `/categoria/[slug]`, `/produto/[slug]`, `/busca`, `/ajuda`, `/carrinho`, 404 | vitrine (estático) | `generateStaticParams` a partir do catálogo |
| `/checkout`, `/checkout/sandbox/[id]`, `/pedido/[id]`, `/pedido/consultar` | loja (Railway) | |
| `/admin/**` | loja | login por token, como hoje |
| `/api/**` | loja | webhooks Dotfy, pós-venda, export CSV, newsletter, disponibilidade |
| `/loja-assets/_next/**` | loja | assets do app dinâmico (ver prefixo abaixo) |
| `/images/**`, `/_next/static/**` (da vitrine), demais estáticos | vitrine | |

Prefixos encaminhados ao Railway pelo Worker: `/checkout`, `/pedido`, `/admin`, `/api`, `/loja-assets`. Tudo o mais é asset estático; sem asset, 404 da vitrine.

### Worker (apps/vitrine/worker.ts + wrangler.jsonc)

- `assets: { directory: "./out", not_found_handling: "404-page", run_worker_first: ["/checkout*", "/pedido*", "/admin*", "/api*", "/loja-assets*"] }`.
- Para os prefixos acima, o Worker reconstrói a URL com origem `LOJA_ORIGIN` (variável do Worker, ex.: `https://pinkgo-loja.up.railway.app`), remove `/loja-assets` quando presente, repassa método, corpo **sem alterar** (a assinatura HMAC do webhook depende do corpo bruto), headers e cookies; devolve a resposta como veio (status, `Set-Cookie`, `Location`). Acrescenta `X-Forwarded-Host: www.we-pink-rosa.com.br` e `X-Forwarded-Proto: https`.
- Domínio customizado do Worker: `www.we-pink-rosa.com.br`. Redirect Rule do Cloudflare: `we-pink-rosa.com.br/*` → `https://www.we-pink-rosa.com.br/$1` (301). Isso aposenta a gambiarra de raiz via Netlify.
- Webhook da Dotfy e o cron de reenvio do pós-venda são cadastrados **direto no domínio do Railway**, não passam pelo Worker (menos um salto, sem contar na cota do Worker). O `webhookUrl` enviado à Dotfy na criação do checkout passa a usar `LOJA_PUBLIC_URL` (domínio do Railway), enquanto `successUrl`/`cancelUrl`/links de e-mail continuam em `NEXT_PUBLIC_SITE_URL` (`www`).

### App da loja (Railway)

- É o código atual com as páginas da vitrine removidas e `assetPrefix: "/loja-assets"` em `next.config.ts`; `images.unoptimized: true` (fotos já são .webp processadas; evita `/_next/image`).
- `next.config.ts` ganha `headers()` com `X-Robots-Tag: noindex` e `Referrer-Policy: no-referrer` em `/admin/*` e `/pedido/*` (hoje a Netlify faz isso).
- Links que saem da loja para a vitrine (logo, menu, "continuar comprando") usam `<a>` comum, não `<Link>`: evita o roteador do Next tentar buscar RSC de uma página que é HTML estático em outro app. Mesma regra na vitrine para links que entram na loja ("Finalizar compra", "Meus pedidos", admin). Os componentes compartilhados recebem um `CrossAppLink` que faz isso.
- Nova rota `GET /api/catalogo/disponibilidade?slugs=a,b` → `{ [slug]: { active, stock, priceCents } }`, com `Cache-Control: public, max-age=60`. Usada pela vitrine (abaixo).
- Nova rota `POST /api/newsletter` (JSON `{ email, website }`) com a mesma validação e honeypot da server action atual; a vitrine chama por `fetch`. A server action continua existindo para o rodapé das páginas da loja.
- Prisma: `prisma/migrations/` com as 4 migrations atuais movidas (sem renomear) + `migration_lock.toml`; `prisma` em `dependencies`; `railway.json` com `preDeployCommand: "npx prisma migrate deploy"`; `src/lib/prisma.ts` só com `DATABASE_URL`. `@netlify/database`, `netlify.toml` e a pasta `netlify/` saem.
- Variáveis no Railway: `DATABASE_URL` (referência ao Postgres), `NEXT_PUBLIC_SITE_URL=https://www.we-pink-rosa.com.br`, `LOJA_PUBLIC_URL=https://<serviço>.up.railway.app`, `NEXT_PUBLIC_STORE_NAME`, fretes, `ADMIN_TOKEN`, `DOTFY_*`, `POSTSALE_*`.

### App da vitrine (Cloudflare)

- `output: "export"`, `images.unoptimized: true`, `trailingSlash: false`.
- Páginas e componentes de catálogo passam a ler de `@pinkgo/shared/catalog` (síncrono, em build). `getCategories`, `getFeaturedProducts`, `getProductsByCategory`, `getProductBySlug`, `getRelatedProducts`, `searchProducts` ganham versões puras no pacote compartilhado, com a mesma assinatura de resultado que as de hoje (mesmos campos de `Product`/`Category`, ids estáveis derivados do slug), para os componentes não mudarem.
- `/busca`, `/produtos` e a ordenação de `/categoria/[slug]` viram **client components** que leem `useSearchParams` e filtram/ordenam um `catalog.json` embutido no bundle (15 produtos; tamanho desprezível). A página servidora exporta a casca estática e o client component dentro de `<Suspense>`.
- **Estoque e preço reais**: a página de produto e os cards renderizam com os dados do catálogo e, no cliente, um hook consulta `/api/catalogo/disponibilidade` para os slugs visíveis; se `active=false` ou `stock<=0`, marca "esgotado" e desabilita comprar; se `priceCents` divergir do estático, mostra o preço do servidor. Falha na consulta = fica o estático (checkout recalcula tudo pelo banco de qualquer jeito, como hoje).
- Rodapé: `NewsletterForm` da vitrine envia `fetch("/api/newsletter")`.
- Layout da vitrine perde `force-dynamic`; `metadataBase` = `NEXT_PUBLIC_SITE_URL`.
- Build: `next build` → `out/`; `wrangler deploy` publica assets + Worker. Variáveis do Worker: `LOJA_ORIGIN`.

### Dev local

- `apps/loja`: `next dev -p 3002` com `DATABASE_URL` apontando para o database `pinkgo_dev` no Postgres do Railway (decisão do desenho de 30/10; porta 3002 por causa de 3000/3001/3100 ocupadas).
- `apps/vitrine`: `next dev -p 3004` com `rewrites()` **só em dev** encaminhando os mesmos cinco prefixos para `http://localhost:3002`, imitando o Worker. Em produção o `next.config` não tem rewrites (export não suporta).
- Script raiz: `npm run dev` sobe os dois (concurrently). `npm test` roda o vitest dos dois apps e do pacote.
- O loop de recarregamento visto hoje no navegador com `netlify dev` na 3002 deve desaparecer junto com o `netlify dev`; se persistir com `next dev` puro, vira bug a investigar antes do corte.

### Dados e corte

1. Código pronto, `npm run typecheck`, `npm run lint`, `npm test`, builds dos dois apps verdes.
2. Railway: projeto, Postgres, serviço `loja` (root `apps/loja`), variáveis, deploy, `migrate deploy` aplicando 4 migrations, smoke no domínio `*.up.railway.app` (`/admin/login`, `/checkout`, webhook sandbox).
3. Cópia de dados Netlify → Railway (se a URL de leitura do Netlify DB estiver acessível; senão pular e avisar — hoje só há pedidos de teste do sandbox).
4. Cloudflare: zona criada, nameservers trocados pelo usuário no registro.br, Worker publicado com `LOJA_ORIGIN`, domínio customizado `www`, Redirect Rule da raiz.
5. Smoke no `www`: home com produtos e fotos, produto → adicionar → `/checkout` com carrinho preenchido, pagamento sandbox até `/pedido/[id]` pago, pós-venda disparado, `/admin` com login, `/admin/clientes` com o cliente criado, CSV.
6. Dotfy: quando a conta existir, webhook aponta para o domínio do Railway.
7. Netlify: parar o site (manter o time/DNS até confirmar que o Cloudflare responde).

## Decisões tomadas após a revisão do construtor (minhas, em 2026-11-13)

- **Atualização do catálogo continua pelo gerador de SQL.** `scripts/generate-seed-sql.ts` passa a escrever em `apps/loja/prisma/migrations/` e segue fixando ids determinísticos (`prod_<slug>`, `cat_<slug>`). A vitrine usa exatamente esses ids ao montar `Product`/`Category` a partir do catálogo, então o carrinho continua guardando `productId` e o `checkoutSchema`/`createOrderWithCheckout` não mudam. `railway.json` roda só `prisma migrate deploy` (sem `db seed`). Procedimento para mudar catálogo: editar `packages/shared/catalog`, gerar migration, deploy do Railway **primeiro** (banco), depois `wrangler deploy` (vitrine); na janela entre os dois a consulta de disponibilidade já mostra o preço novo.
- **Domínio do Railway fica público por enquanto**, para permitir o smoke antes do corte de DNS. O app da loja ganha a variável `CANONICAL_HOST` (vazia durante o smoke): quando preenchida com `www.we-pink-rosa.com.br`, requisições cujo `X-Forwarded-Host`/`Host` não seja o canônico recebem 308 para o `www`, exceto `/api/webhooks/*` e `/api/postsale/retry`, que precisam continuar respondendo pelo domínio do Railway. Ligar isso é o último passo do corte. O projeto de segurança seguinte decide se endurece mais (Cloudflare Access no `/admin`, por exemplo).

## O que fica para o construtor

- Nome do pacote compartilhado, organização interna de pastas, como gerar `images.json` (script em `packages/shared/scripts`).
- Estrutura do Worker (um arquivo basta), tratamento de erro quando o Railway não responde (502 com página simples).
- Se usa `concurrently` ou dois terminais no dev.
- Detalhes do `railway.json`, `wrangler.jsonc`, workflows de CI (fora do escopo mínimo; deploy manual por CLI basta).

## Verificações que o plano deve conter

- Carrinho persiste de `/produto/x` (vitrine) até `/checkout` (loja) no mesmo domínio, no navegador real.
- Nenhum 404 de `/_next/static` ou `/loja-assets` em nenhuma página dos dois apps.
- Webhook assinado da Dotfy processado via domínio do Railway e também via `www` (corpo bruto intacto).
- Cookie do admin funciona via `www` (login, navegar, sair).
- `https://we-pink-rosa.com.br/produtos` → 301 → `https://www.we-pink-rosa.com.br/produtos`.
- Produto com `stock=0` no banco aparece como esgotado na vitrine estática após a consulta de disponibilidade.
