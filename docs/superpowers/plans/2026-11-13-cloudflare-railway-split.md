# Vitrine no Cloudflare + loja no Railway — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dividir a PinkGo em uma vitrine estática servida por um Worker do Cloudflare e um app dinâmico (checkout, pedido, admin, APIs, webhooks) no Railway com Postgres, sob o único domínio `www.we-pink-rosa.com.br`.

**Architecture:** Monorepo npm workspaces com `apps/vitrine` (Next 16 `output: "export"`), `apps/loja` (o app atual sem as páginas de catálogo, `assetPrefix: "/loja-assets"`) e `packages/shared` (catálogo com ids determinísticos, carrinho, componentes). Um Worker serve `out/` como Static Assets e encaminha `/checkout`, `/pedido`, `/admin`, `/api` e `/loja-assets` para `LOJA_ORIGIN` (Railway) preservando corpo e cookies. A vitrine confere estoque/preço reais via `GET /api/catalogo/disponibilidade`.

**Tech Stack:** Next.js 16.4, React 19, Tailwind 4, Prisma 6 + Postgres (Railway), Zustand, Zod, Vitest, Cloudflare Workers + Static Assets (wrangler 4), Railway CLI 5.57, npm workspaces.

**Spec:** `docs/superpowers/specs/2026-11-13-cloudflare-railway-split-design.md`

## Global Constraints

- Domínio canônico: `https://www.we-pink-rosa.com.br`; raiz redireciona 301 para `www`.
- Prefixos encaminhados ao Railway, exatamente: `/checkout`, `/pedido`, `/admin`, `/api`, `/loja-assets`.
- Ids do catálogo: `prod_<slug>` para produto, `cat_<slug>` para categoria, iguais em `generate-seed-sql.ts`, no banco e na vitrine.
- `images.unoptimized: true` nos dois apps. Fotos em `apps/vitrine/public/images` (fonte única); a loja referencia por URL absoluta `NEXT_PUBLIC_SITE_URL + path`.
- Links que cruzam de um app para o outro usam `<a>` (componente `CrossAppLink`), nunca `next/link`.
- Webhook da Dotfy e `POST /api/postsale/retry` sempre acessíveis pelo domínio do Railway, mesmo com `CANONICAL_HOST` ligado.
- Corpo das requisições encaminhadas pelo Worker passa intacto (HMAC do webhook).
- Migrations Prisma em `apps/loja/prisma/migrations/`, sem renomear as 4 existentes; nada mais em `netlify/`.
- Portas locais: loja 3002, vitrine 3004, `wrangler dev` 8787. Não tocar em 3000/3001/3100.
- Commits terminam com `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.
- Logins interativos (`railway login`, `wrangler login`) e troca de nameservers são do usuário; o plano para e pede.

## Review Focus

1. **Assets da loja sob `/loja-assets`**: `GET /loja-assets/_next/static/<chunk>` no servidor da loja deve responder 200 (Next trata `assetPrefix` com caminho). Se 404, páginas da loja quebram via Worker. → Task 4, Step 6.
2. **Server action atrás do proxy**: enviar o formulário de checkout via `wrangler dev` (Origin `localhost:8787`, Host do upstream `localhost:3002`) deve criar o pedido, não "Invalid Server Actions request". → Task 6, Step 7.
3. **Webhook através do Worker**: POST assinado em `http://localhost:8787/api/webhooks/dotfy` deve responder `ok: true` (corpo bruto intacto). → Task 6, Step 8.
4. **Export estático com entrada inválida**: `/produto/nao-existe` e `/categoria/nao-existe` devem cair no 404 estático; `/busca` sem `q` e `/busca?q=` devem renderizar estado vazio sem erro de cliente. → Task 5, Step 9.
5. **`CANONICAL_HOST` ligado**: `GET /admin` pelo host do Railway → 308 para `www`; `POST /api/webhooks/dotfy` pelo mesmo host → processado. → Task 4, Step 3 (unitário) e Task 9, Step 6 (real).

---

### Task 0: Fechar o trabalho pendente e abrir a branch

**Files:**
- Modify: nada novo; commit do que está no working tree (pós-venda e painel de clientes).

- [ ] **Step 1: Verificar o estado**

Run: `npm run typecheck && npm run lint && npm test`
Expected: sem erros; `Tests 36 passed`.

- [ ] **Step 2: Commit do trabalho pendente na master**

```bash
git add -A
git commit -m "Pós-venda por webhook (order.paid), painel /admin com clientes e leads, vitest

Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"
```

- [ ] **Step 3: Criar a branch**

Run: `git checkout -b feat/cloudflare-railway`
Expected: `Switched to a new branch`.

---

### Task 1: Monorepo: app atual vira `apps/loja`, migrations no Prisma, Netlify fora

**Files:**
- Create: `package.json` (raiz, workspaces), `apps/loja/package.json`, `apps/loja/prisma/migrations/migration_lock.toml`, `tsconfig.base.json`
- Move (git mv): `src/`, `prisma/`, `public/`, `scripts/`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `.env`, `.env.example` → `apps/loja/`; `netlify/database/migrations/*` → `apps/loja/prisma/migrations/`
- Delete: `netlify.toml`, `netlify/`, `.netlify/` (ignorado), dependência `@netlify/database`
- Modify: `apps/loja/src/lib/prisma.ts`, `apps/loja/prisma/schema.prisma` (generator), `apps/loja/scripts/generate-seed-sql.ts` (destino), `.gitignore`, `AGENTS.md` (nota do monorepo)

**Interfaces:**
- Produces: scripts raiz `npm run dev:loja`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build:loja` que delegam com `-w apps/loja`; workspace `apps/loja` com os scripts atuais (`dev` = `next dev -p 3002`).

- [ ] **Step 1: Criar o `package.json` raiz**

`{"name":"pinkgo","private":true,"workspaces":["apps/*","packages/*"],"scripts":{"dev:loja":"npm run dev -w apps/loja","build:loja":"npm run build -w apps/loja","typecheck":"npm run typecheck --workspaces --if-present","lint":"npm run lint --workspaces --if-present","test":"npm test --workspaces --if-present"}}`. Engines `node >=24`.

- [ ] **Step 2: Mover o app**

`git mv` dos itens listados. `apps/loja/package.json` recebe nome `@pinkgo/loja`, as dependências e scripts atuais, com `dev: "next dev -p 3002"`, `build: "prisma generate && next build"`, `start: "next start -p ${PORT:-3002}"`; `prisma` sai de devDependencies para dependencies; remove `@netlify/database`. `tsconfig.json` da loja mantém `paths: {"@/*": ["./src/*"]}`.

- [ ] **Step 3: Migrations**

`git mv netlify/database/migrations/<4 pastas> apps/loja/prisma/migrations/`; criar `migration_lock.toml` com `provider = "postgresql"`. Em `generate-seed-sql.ts`, destino passa a `prisma/migrations` (relativo a `apps/loja`). Apagar `netlify.toml` e `netlify/`.

- [ ] **Step 4: Prisma só com `DATABASE_URL`**

`src/lib/prisma.ts`: remover `NETLIFY_DATABASE_URL`/`NETLIFY_DB_URL`; usar `process.env.DATABASE_URL` e lançar erro claro se vazio. `schema.prisma`: `binaryTargets = ["native"]`; comentários de Netlify/Vercel atualizados para Railway.

- [ ] **Step 5: Instalar e verificar**

Run (raiz): `npm install && npm run typecheck && npm run lint && npm test`
Expected: tudo verde; `Tests 36 passed`. `git status` sem arquivos fora de `apps/loja` além dos de raiz.

- [ ] **Step 6: Build da loja sem banco**

Run: `npm run build:loja`
Expected: `next build` conclui (páginas são dinâmicas; nenhuma consulta no build).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Monorepo: app vira apps/loja, migrations no Prisma, Netlify removida

Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"
```

---

### Task 2: Railway: projeto, Postgres, banco de dev e `.env` local

**Files:**
- Create: `railway.json` (raiz)
- Modify: `apps/loja/.env` (DATABASE_URL → `pinkgo_dev`), `apps/loja/.env.example`

**Interfaces:**
- Produces: serviço Railway `loja` (ainda sem deploy), variáveis definidas, `DATABASE_URL` local apontando para `pinkgo_dev` no Postgres do Railway.

- [ ] **Step 1: Login (usuário)**

Pedir ao usuário: `! railway login`. Run: `railway whoami`. Expected: e-mail do usuário.

- [ ] **Step 2: Projeto e serviços**

Run: `railway init --name pinkgo` (na raiz), `railway add --database postgres`, `railway add --service loja`, `railway link` ao serviço `loja`.
Expected: `railway status` lista `Postgres` e `loja`.

- [ ] **Step 3: Variáveis do serviço `loja` (sem ecoar valores)**

Via `railway variables --set` a partir de `apps/loja/.env` e do que estava na Netlify: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `NEXT_PUBLIC_SITE_URL=https://www.we-pink-rosa.com.br`, `NEXT_PUBLIC_STORE_NAME=PinkGo`, `FREE_SHIPPING_THRESHOLD_CENTS`, `DEFAULT_SHIPPING_CENTS`, `ADMIN_TOKEN` (novo, aleatório 32 bytes hex), `DOTFY_MODE=sandbox`, `DOTFY_WEBHOOK_SECRET` (novo aleatório), `DOTFY_SIGNATURE_HEADER=x-dotfy-signature`, `POSTSALE_WEBHOOK_URL=` (vazio), `POSTSALE_WEBHOOK_SECRET=` (vazio), `LOJA_PUBLIC_URL` (preencher na Task 7 após gerar domínio), `CANONICAL_HOST=` (vazio), `NODE_ENV=production`.
Expected: `railway variables` lista os nomes.

- [ ] **Step 4: `railway.json`**

```json
{ "$schema": "https://railway.com/railway.schema.json",
  "build": { "builder": "RAILPACK", "buildCommand": "npm ci && npm run build -w apps/loja" },
  "deploy": { "startCommand": "npm run start -w apps/loja", "preDeployCommand": "npx prisma migrate deploy --schema apps/loja/prisma/schema.prisma", "healthcheckPath": "/api/webhooks/dotfy", "restartPolicyType": "ON_FAILURE" } }
```

- [ ] **Step 5: Banco de desenvolvimento**

Sem `psql` na máquina, criar o database pelo Prisma: `railway variables -s Postgres` → copiar `DATABASE_PUBLIC_URL`; Run: `echo "CREATE DATABASE pinkgo_dev;" | DATABASE_URL="<DATABASE_PUBLIC_URL>" npx prisma db execute --stdin --schema apps/loja/prisma/schema.prisma`.
Expected: sem erro (segunda execução falha com "already exists", o que é aceitável).

- [ ] **Step 6: `.env` local e migrations no dev**

`apps/loja/.env`: `DATABASE_URL` = URL pública com `/pinkgo_dev` no final. Run: `npx prisma migrate deploy -w apps/loja` (ou `cd apps/loja && npx prisma migrate deploy`).
Expected: `4 migrations found ... applied`.

- [ ] **Step 7: Dev local sem Netlify**

Run: `npm run dev:loja` (3002) e `curl -s -o /dev/null -w "%{http_code}" http://localhost:3002/`; abrir `http://localhost:3002/admin/login` no navegador.
Expected: 200 com produtos; admin abre e **não** recarrega em loop (se recarregar, parar e investigar antes de seguir).

- [ ] **Step 8: Commit**

```bash
git add railway.json apps/loja/.env.example
git commit -m "Railway: config de build/deploy e banco de desenvolvimento

Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"
```

---

### Task 3: `packages/shared`: catálogo puro com ids determinísticos

**Files:**
- Create: `packages/shared/package.json` (`@pinkgo/shared`, `"exports"` apontando para `.ts`), `packages/shared/tsconfig.json`, `packages/shared/vitest.config.ts`
- Move: `apps/loja/prisma/data/catalog.ts` → `packages/shared/catalog/data.ts`
- Create: `packages/shared/catalog/images.json` (gerado), `packages/shared/scripts/build-images-manifest.ts`, `packages/shared/catalog/index.ts`, `packages/shared/catalog/__tests__/catalog.test.ts`
- Modify: `apps/loja/prisma/seed.ts`, `apps/loja/scripts/generate-seed-sql.ts` (importam de `@pinkgo/shared/catalog`), `apps/loja/next.config.ts` (`transpilePackages: ["@pinkgo/shared"]`)

**Interfaces:**
- Produces, em `@pinkgo/shared/catalog`:
  - `type CatalogCategory = { id: string; slug: string; name: string; tagline: string | null; description: string | null; sortOrder: number }`
  - `type CatalogProduct = { id, slug, name, tagline, description, notes, howToUse, volume, priceCents, compareAtPriceCents, image, gallery: string[], badge, gender, featured, stock, active: true, categoryId, category: CatalogCategory }` (mesmos nomes/tipos de `Product & { category }` do Prisma, `gallery` já como array)
  - `getCategories(): CatalogCategory[]`, `getCategoryBySlug(slug)`, `getFeaturedProducts(limit=8)`, `getProductsByCategory(slug, limit?)`, `getProductBySlug(slug)`, `getRelatedProducts(product, limit=4)`, `getAllActiveProducts()`, `searchProducts({ q?, category?, sort?: CatalogSort, gender? })` com a mesma semântica de `apps/loja/src/lib/catalog.ts`, mas síncronas.
  - `productId(slug) = "prod_" + slug`, `categoryId(slug) = "cat_" + slug`.
  - `IMAGES: Record<folder, string[]>` de `images.json` (caminhos `/images/<folder>/<arquivo>` ordenados).

- [ ] **Step 1: Teste do manifesto e dos ids**

```ts
it("gera prod_<slug> e cat_<slug> e as fotos da pasta", () => {
  const p = getProductBySlug("body-butter-fatal-black-for-her")!;
  expect(p.id).toBe("prod_body-butter-fatal-black-for-her");
  expect(p.category.id).toBe("cat_bath-body");
  expect(p.gallery[0]).toMatch(/^\/images\/id-15\//);
  expect(p.image).toBe(p.gallery[0]);
});
it("searchProducts ordena por desconto e filtra por q", () => { /* mesmos casos de hoje: 'desconto' decrescente por discountPercent; q casa em name/tagline/notes sem acento-sensibilidade igual ao Prisma (contains insensitive) */ });
it("getRelatedProducts exclui o próprio e prioriza a categoria", ...);
```

- [ ] **Step 2: Rodar e ver falhar** — Run: `npx vitest run -w packages/shared`. Expected: módulo inexistente.

- [ ] **Step 3: Implementar**

`build-images-manifest.ts` lê `apps/vitrine/public/images` (Task 5 move as fotos; até lá, aceitar `IMAGES_DIR` por env apontando para `apps/loja/public/images`) e grava `images.json`. `catalog/index.ts` monta `CatalogProduct[]` uma vez a partir de `data.ts` + `images.json`, com as funções acima. `searchProducts` reproduz `apps/loja/src/lib/catalog.ts:49-96`.

- [ ] **Step 4: Loja consome o pacote**

`seed.ts` e `generate-seed-sql.ts` importam `categories`, `products` e `IMAGES` de `@pinkgo/shared/catalog` (parar de ler o disco). Regenerar a migration de catálogo **não** é necessário: conferir com `npx tsx apps/loja/scripts/generate-seed-sql.ts __dry` que o SQL gerado é idêntico ao de `20261026223602_seed_catalog` (diff vazio, fora o timestamp do cabeçalho).

- [ ] **Step 5: Verificar** — Run (raiz): `npm run typecheck && npm test`. Expected: verde, incluindo os novos testes.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "packages/shared: catálogo puro com ids determinísticos e manifesto de fotos" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"`

---

### Task 4: Loja pronta para viver atrás do Worker

**Files:**
- Modify: `apps/loja/next.config.ts`, `apps/loja/src/lib/dotfy.ts` (`getLojaPublicUrl()`), `apps/loja/src/lib/orders.ts` (`webhookUrl`), `apps/loja/src/app/actions/newsletter.ts` (reusa validação)
- Create: `apps/loja/src/proxy.ts`, `apps/loja/src/lib/canonical.ts`, `apps/loja/src/lib/__tests__/canonical.test.ts`, `apps/loja/src/app/api/catalogo/disponibilidade/route.ts`, `apps/loja/src/app/api/newsletter/route.ts`, `apps/loja/src/lib/images.ts` (`absoluteImage(path)`), `apps/loja/src/lib/__tests__/availability.test.ts`

**Interfaces:**
- Produces:
  - `canonicalRedirect(req: { host: string; forwardedHost: string | null; pathname: string; search: string }, canonicalHost: string | undefined): string | null` → URL de redirecionamento 308 ou `null`. Caminhos isentos: `/api/webhooks/` (prefixo) e `/api/postsale/retry`.
  - `GET /api/catalogo/disponibilidade?slugs=a,b` → `{ [slug]: { active: boolean; stock: number; priceCents: number } }`, `Cache-Control: public, max-age=60`, máximo 50 slugs, 400 se vazio.
  - `POST /api/newsletter` JSON `{ email, website }` → `{ ok: true }` (também para honeypot) ou `400 { error }`; usa `newsletterSchema` e `subscribeLead`.
  - `getLojaPublicUrl()` = `LOJA_PUBLIC_URL` ou `getSiteUrl()`.

- [ ] **Step 1: Testes do canônico e da disponibilidade**

```ts
it("sem CANONICAL_HOST não redireciona", () => expect(canonicalRedirect({host:"x.up.railway.app",forwardedHost:null,pathname:"/admin",search:""}, undefined)).toBeNull());
it("host errado redireciona preservando caminho e query", () => expect(canonicalRedirect({host:"x.up.railway.app",forwardedHost:null,pathname:"/pedido/1",search:"?t=a"},"www.we-pink-rosa.com.br")).toBe("https://www.we-pink-rosa.com.br/pedido/1?t=a"));
it("x-forwarded-host canônico passa", ...toBeNull());
it("webhook e retry nunca redirecionam", ... "/api/webhooks/dotfy" e "/api/postsale/retry" → null);
it("parseSlugs limita a 50 e remove vazios", ...);
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run -w apps/loja`. Expected: falha por módulo ausente.

- [ ] **Step 3: Implementar `canonical.ts` e `proxy.ts`**

`proxy.ts` (Next 16): `export function proxy(req: NextRequest)`; matcher `['/((?!_next/static|_next/image|favicon.ico).*)']`; lê `process.env.CANONICAL_HOST`; se `canonicalRedirect` devolver URL → `NextResponse.redirect(url, 308)`.

- [ ] **Step 4: Rotas e config**

`next.config.ts`: `assetPrefix: "/loja-assets"`, `images.unoptimized: true`, `transpilePackages`, `experimental.serverActions.allowedOrigins: ["www.we-pink-rosa.com.br", "localhost:8787", "localhost:3004"]`, `async headers()` com `X-Robots-Tag: noindex, nofollow` e `Referrer-Policy: no-referrer` para `/admin/:path*` e `/pedido/:path*`. Rotas `disponibilidade` e `newsletter` conforme Interfaces. `orders.ts`: `webhookUrl: \`${getLojaPublicUrl()}/api/webhooks/dotfy\``. `images.ts`: `absoluteImage(p)` = `getSiteUrl() + p` quando relativo; usar nas páginas `/pedido/[id]`, sandbox e admin onde houver `<img>`/`ProductImage` de item.

- [ ] **Step 5: Testes verdes.** Run: `npm test -w apps/loja`. Expected: PASS.

- [ ] **Step 6: Verificar `assetPrefix` no servidor (Review Focus 1)**

Run: `npm run dev:loja`; `curl -s http://localhost:3002/admin/login | grep -o '/loja-assets/_next/static/[^"]*\.js' | head -1` e depois `curl -s -o /dev/null -w "%{http_code}" "http://localhost:3002<caminho>"`.
Expected: 200. Se 404: acrescentar em `next.config.ts` `rewrites: { beforeFiles: [{ source: "/loja-assets/_next/:path*", destination: "/_next/:path*" }] }` e repetir até 200.

- [ ] **Step 7: Verificar disponibilidade e newsletter**

Run: `curl -s "http://localhost:3002/api/catalogo/disponibilidade?slugs=body-butter-fatal-black-for-her"`; `curl -s -X POST http://localhost:3002/api/newsletter -H "content-type: application/json" -d '{"email":"teste@exemplo.com","website":""}'`.
Expected: JSON com `active:true, stock, priceCents:5990`; `{"ok":true}` e cliente novo em `/admin/clientes`.

- [ ] **Step 8: Commit** — `git commit -am "Loja atrás do proxy: assetPrefix, host canônico, disponibilidade e newsletter por API" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"`

---

### Task 5: `packages/shared/ui` e `apps/vitrine` estática

**Files:**
- Move para `packages/shared/ui/`: `components/layout/*`, `components/cart/*`, `components/product/*`, `components/home/*`, `store/cart.ts`, `lib/money.ts`, `app/globals.css` (vira `styles/theme.css` sem o `@import "tailwindcss"`)
- Create: `packages/shared/ui/CrossAppLink.tsx`, `apps/vitrine/` (package.json `@pinkgo/vitrine`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `src/app/{layout,page,not-found}.tsx`, `src/app/globals.css`, `src/app/{produtos,busca,ajuda,carrinho}/page.tsx`, `src/app/categoria/[slug]/page.tsx`, `src/app/produto/[slug]/page.tsx`, `src/components/catalog/{ProductsClient,SearchClient,CategoryClient}.tsx`, `src/components/availability/{useAvailability.ts,AvailabilityProvider.tsx}`, `src/components/NewsletterFormFetch.tsx`, `src/lib/__tests__/sort.test.ts`)
- Move: `apps/loja/public/images` → `apps/vitrine/public/images`; `apps/loja/public/*` demais estáticos (favicon etc.) copiados para a vitrine
- Delete em `apps/loja`: `src/app/{page,not-found}.tsx` (substituir por redirect/404 mínimos), `src/app/{produtos,busca,ajuda,carrinho,categoria,produto}/`, `src/lib/catalog.ts` (manter só o que a loja usa: `getProductsByIds` para o checkout)
- Modify: `apps/loja/src/app/layout.tsx` (Header/Footer do pacote, `CrossAppLink`), `apps/loja/src/app/globals.css` (`@import "tailwindcss"; @import "@pinkgo/shared/styles/theme.css"; @source "../../../../packages/shared";`)

**Interfaces:**
- Consumes: `@pinkgo/shared/catalog` (Task 3); `/api/catalogo/disponibilidade` (Task 4).
- Produces:
  - `CrossAppLink({ href, ...props })`: `<a>` com `href` tal qual; usado para `/checkout`, `/pedido/consultar`, `/admin`, e na loja para `/`, `/produtos`, `/categoria/*`, `/produto/*`, `/busca`, `/carrinho`.
  - `useAvailability(slugs: string[]): Record<slug, { active; stock; priceCents }> | null` (fetch único por página, `null` em falha).
  - `sortProducts(products, sort: CatalogSort)` e `filterProducts(products, q)` puros em `packages/shared/catalog` (reaproveitados pelos client components), testados.
  - `apps/vitrine/next.config.ts`: `output: process.env.STATIC_EXPORT ? "export" : undefined`, `images.unoptimized: true`, `transpilePackages`, `trailingSlash: false`, `rewrites()` só quando `!STATIC_EXPORT`: os 5 prefixos → `http://localhost:3002/:path*`.
  - Scripts: `dev: next dev -p 3004`, `build: STATIC_EXPORT=1 next build` (usar `cross-env`), saída `out/`.

- [ ] **Step 1: Testes puros de ordenação/filtro** — em `packages/shared/catalog/__tests__/sort.test.ts`: `menor-preco` crescente, `maior-preco` decrescente, `desconto` por `discountPercent` decrescente, `novidades` por `badge === "novidade"` primeiro; `filterProducts(all, "fatal")` retorna o body butter. Run e ver falhar.

- [ ] **Step 2: Implementar `sortProducts`/`filterProducts`** extraindo de `searchProducts`. Testes verdes.

- [ ] **Step 3: Mover UI e estilos para o pacote**

`git mv` dos componentes; ajustar imports `@/` → relativos dentro do pacote; `theme.css` exporta `:root`, `@theme inline`, utilitários. Links cruzados viram `CrossAppLink`. `NewsletterForm` do pacote aceita prop `action` (server action, loja) **ou** `endpoint` (fetch, vitrine): implementar como dois componentes finos sobre um `NewsletterFields` comum.

- [ ] **Step 4: Loja compila com o pacote** — Run: `npm run typecheck -w apps/loja && npm run lint -w apps/loja && npm run dev:loja`; abrir `/admin` e `/checkout`. Expected: sem erro; Header/Footer com estilos (classes do pacote enxergadas pelo `@source`).

- [ ] **Step 5: Criar `apps/vitrine`** com as páginas movidas. Regras: `generateStaticParams` + `export const dynamicParams = false` em `categoria/[slug]` e `produto/[slug]`; `produtos`, `busca` e a ordenação de `categoria` em client components dentro de `<Suspense>` usando `useSearchParams`; `layout.tsx` sem `force-dynamic`, `metadataBase` de `NEXT_PUBLIC_SITE_URL`; `AvailabilityProvider` envolve grid/página de produto e aplica `soldOut`/preço do servidor; `/carrinho` idêntico (cliente). `.env.example` da vitrine: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_STORE_NAME`.

- [ ] **Step 6: Loja sem as páginas de catálogo** — `apps/loja/src/app/page.tsx` = `redirect(getSiteUrl())`; `not-found.tsx` mínimo com `CrossAppLink` para `/`. `lib/catalog.ts` reduzido a `getProductsByIds`.

- [ ] **Step 7: Dev dos dois juntos** — raiz: `dev: concurrently -n loja,vitrine "npm run dev -w apps/loja" "npm run dev -w apps/vitrine"` (instalar `concurrently`). Run: `npm run dev`; `curl -s -o /dev/null -w "%{http_code}" http://localhost:3004/` e `.../3004/checkout` (rewrite). Expected: 200 e 200 (HTML do checkout vindo da 3002).

- [ ] **Step 8: Export estático** — Run: `npm run build -w apps/vitrine`. Expected: `out/index.html`, `out/404.html`, `out/produto/<15 slugs>.html`, `out/categoria/<5>.html`, `out/busca.html`; nenhum aviso de `useSearchParams` fora de Suspense.

- [ ] **Step 9: Entradas inválidas (Review Focus 4)** — Run: `npx serve apps/vitrine/out -l 3005` (ou `python -m http.server`) e abrir no navegador `/produto/nao-existe`, `/categoria/nao-existe`, `/busca`, `/busca?q=`. Expected: 404 da vitrine nas duas primeiras; estado "nenhum resultado"/lista completa sem erro no console nas duas últimas.

- [ ] **Step 10: Suíte completa** — Run (raiz): `npm run typecheck && npm run lint && npm test`. Expected: verde.

- [ ] **Step 11: Commit** — `git add -A && git commit -m "Vitrine estática (apps/vitrine) e UI compartilhada; loja só com rotas dinâmicas" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"`

---

### Task 6: Worker do Cloudflare e teste ponta a ponta local

**Files:**
- Create: `apps/vitrine/worker/index.ts`, `apps/vitrine/worker/route.ts`, `apps/vitrine/worker/__tests__/route.test.ts`, `apps/vitrine/wrangler.jsonc`, `apps/vitrine/.dev.vars.example`
- Modify: `apps/vitrine/package.json` (scripts `cf:dev`, `cf:deploy`), `apps/vitrine/tsconfig.json` (types `@cloudflare/workers-types`), raiz `.gitignore` (`.wrangler/`)

**Interfaces:**
- Produces:
  - `UPSTREAM_PREFIXES = ["/checkout", "/pedido", "/admin", "/api", "/loja-assets"] as const`
  - `isUpstreamPath(pathname: string): boolean` (prefixo exato ou seguido de `/`; `/apix` não casa)
  - `buildUpstreamRequest(req: Request, lojaOrigin: string, publicHost: string): Request` → mesma URL com origem trocada, método, headers e corpo originais (`duplex: "half"`), mais `x-forwarded-host: publicHost`, `x-forwarded-proto: https`.
  - `wrangler.jsonc`: `name: "pinkgo-vitrine"`, `main: "worker/index.ts"`, `compatibility_date: "2026-11-01"`, `assets: { directory: "./out", binding: "ASSETS", not_found_handling: "404-page", run_worker_first: ["/checkout*", "/pedido*", "/admin*", "/api*", "/loja-assets*"] }`, `vars: { LOJA_ORIGIN: "https://SUBSTITUIR.up.railway.app", PUBLIC_HOST: "www.we-pink-rosa.com.br" }`, `routes: [{ pattern: "www.we-pink-rosa.com.br", custom_domain: true }]`.
  - Worker: upstream → `fetch(buildUpstreamRequest(...))` com `redirect: "manual"`; erro de rede → 502 com HTML curto "Loja temporariamente indisponível"; demais → `env.ASSETS.fetch(request)`.

- [ ] **Step 1: Testes do roteador**

```ts
it.each(["/checkout", "/checkout/sandbox/1", "/pedido/x?t=1", "/admin", "/api/webhooks/dotfy", "/loja-assets/_next/static/a.js"])("encaminha %s", p => expect(isUpstreamPath(new URL("https://w"+p).pathname)).toBe(true));
it.each(["/", "/produto/x", "/images/a.webp", "/apix", "/pedidos-lista", "/_next/static/b.js"])("serve estático %s", ...false);
it("troca a origem e mantém método, corpo e headers", async () => { const r = buildUpstreamRequest(new Request("https://www.we-pink-rosa.com.br/api/webhooks/dotfy", {method:"POST", body:'{"a":1}', headers:{"x-dotfy-signature":"s"}}), "https://loja.up.railway.app", "www.we-pink-rosa.com.br"); expect(r.url).toBe("https://loja.up.railway.app/api/webhooks/dotfy"); expect(await r.text()).toBe('{"a":1}'); expect(r.headers.get("x-dotfy-signature")).toBe("s"); expect(r.headers.get("x-forwarded-host")).toBe("www.we-pink-rosa.com.br"); });
```

- [ ] **Step 2: Ver falhar; implementar; ver passar.** Run: `npm test -w apps/vitrine`.

- [ ] **Step 3: Instalar wrangler no workspace** — `npm i -D -w apps/vitrine wrangler @cloudflare/workers-types cross-env`. Scripts: `cf:dev: "wrangler dev --port 8787"`, `cf:deploy: "npm run build && wrangler deploy"`. `.dev.vars.example`: `LOJA_ORIGIN=http://localhost:3002`, `PUBLIC_HOST=localhost:8787`; criar `.dev.vars` local igual.

- [ ] **Step 4: Subir o conjunto** — `npm run dev:loja` (3002), `npm run build -w apps/vitrine`, `npm run cf:dev -w apps/vitrine` (8787). Run: `curl -s -o /dev/null -w "%{http_code}" http://localhost:8787/` e `.../8787/admin/login` e `.../8787/loja-assets/_next/static/<chunk>`. Expected: 200, 200, 200.

- [ ] **Step 5: Carrinho atravessa (anti-objetivo 1)** — no navegador (Chrome do usuário): `http://localhost:8787/produto/body-butter-fatal-black-for-her` → Adicionar → "Finalizar compra" → `/checkout` mostra o item. Expected: item e total no checkout.

- [ ] **Step 6: Nenhum 404 de asset** — DevTools → Network com filtro `_next` nas páginas `/`, `/produto/...`, `/checkout`, `/admin/login`. Expected: zero 404.

- [ ] **Step 7: Server action via proxy (Review Focus 2)** — preencher o checkout com dados fictícios válidos (CPF válido de teste, CEP `01310-100`) e enviar. Expected: redireciona para `/checkout/sandbox/<id>`; aprovar com Pix; `/pedido/<id>` mostra "Pagamento aprovado". `/admin/clientes` lista o cliente.

- [ ] **Step 8: Webhook via Worker (Review Focus 3)** — repetir o `curl` assinado de `docs/DOTFY.md` contra `http://localhost:8787/api/webhooks/dotfy` com um `orderId` existente. Expected: `{"received":true,"ok":true,...}`.

- [ ] **Step 9: Commit** — `git add -A && git commit -m "Worker do Cloudflare: assets estáticos + proxy para a loja; e2e local com wrangler dev" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"`

---

### Task 7: Deploy da loja no Railway e smoke

**Files:**
- Modify: variáveis no Railway (`LOJA_PUBLIC_URL`), `apps/vitrine/wrangler.jsonc` (`LOJA_ORIGIN` real)

- [ ] **Step 1: Deploy** — Run: `railway up --service loja --detach`; acompanhar `railway logs --service loja --build` e `--deployment`. Expected: pre-deploy aplica `4 migrations`; Next `Ready`. Se `prisma: not found`, conferir `prisma` em `dependencies` da loja.

- [ ] **Step 2: Domínio do Railway** — Run: `railway domain --service loja`. Expected: `https://<nome>.up.railway.app`. Gravar em `LOJA_PUBLIC_URL` (`railway variables --set`) e em `wrangler.jsonc` `LOJA_ORIGIN`. Redeploy.

- [ ] **Step 3: Smoke** — `curl` em `/api/webhooks/dotfy` (200 JSON), `/admin/login` (200), `/checkout` (200), `/` (redirect para `www`, 307). Expected conforme.

- [ ] **Step 4: Webhook assinado em produção** — criar um pedido via `wrangler dev` apontando `LOJA_ORIGIN` para o Railway (`.dev.vars` temporário) e aprovar no sandbox. Expected: `/pedido/<id>` pago; `/admin/pedidos` no Railway lista o pedido.

- [ ] **Step 5: Commit** — `git commit -am "Railway: domínio público da loja no Worker" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"`

---

### Task 8: Cópia de dados da Netlify (condicional)

**Files:**
- Create: `apps/loja/scripts/copy-db.ts` (dois `PrismaClient`, upsert por id, ordem Category → Product → Customer → Order → OrderItem → Payment → WebhookEvent → OutboundWebhook)

- [ ] **Step 1: Obter a URL de origem** — Run: `npx netlify env:get NETLIFY_DATABASE_URL --context production` (e, se vazio, `npx netlify db status`). Se não houver acesso: registrar no relatório "cópia pulada: sem acesso ao banco da Netlify; só havia pedidos de teste" e **pular a task**.

- [ ] **Step 2: Copiar e conferir** — Run: `SOURCE_URL=... DATABASE_URL=<Railway prod> npx tsx apps/loja/scripts/copy-db.ts`. Expected: contagens origem × destino iguais por tabela, impressas pelo script.

- [ ] **Step 3: Commit** — script versionado.

---

### Task 9: Cloudflare: zona, DNS, Worker, domínio e corte

**Files:**
- Modify: `apps/vitrine/wrangler.jsonc` (já tem rota); variáveis Railway (`CANONICAL_HOST`)

- [ ] **Step 1: Login (usuário)** — `! npx wrangler login`. Run: `npx wrangler whoami`. Expected: conta do usuário.

- [ ] **Step 2: Zona (usuário, painel)** — instruir: Cloudflare → Add a domain → `we-pink-rosa.com.br` → plano Free → anotar os 2 nameservers → registro.br → alterar DNS para esses nameservers (domínio está `inactive`; isso o reativa). Run periódico: `nslookup -type=NS we-pink-rosa.com.br 1.1.1.1`. Expected: nameservers `*.ns.cloudflare.com`.

- [ ] **Step 3: Publicar o Worker** — Run: `npm run cf:deploy -w apps/vitrine`. Expected: `Deployed pinkgo-vitrine` com rota `www.we-pink-rosa.com.br` (Workers Custom Domain cria o DNS sozinho).

- [ ] **Step 4: Redirect da raiz** — no painel (Rules → Redirect Rules → template "Redirect from root to www") ou via API com token do usuário. Run: `curl -sI https://we-pink-rosa.com.br/produtos | head -3`. Expected: `301` e `location: https://www.we-pink-rosa.com.br/produtos`.

- [ ] **Step 5: Smoke no `www`** — home com produtos e fotos; produto → adicionar → `/checkout` com carrinho; pagamento sandbox até `/pedido/<id>` pago; `/admin/login` → `/admin/clientes` mostra o cliente; `Exportar CSV` baixa; `/api/catalogo/disponibilidade?slugs=...` 200; Network sem 404 de `_next`/`loja-assets`.

- [ ] **Step 6: Ligar o canônico (Review Focus 5)** — `railway variables --set CANONICAL_HOST=www.we-pink-rosa.com.br` + redeploy. Run: `curl -sI https://<loja>.up.railway.app/admin | head -3` → `308` para `www`; `curl -s https://<loja>.up.railway.app/api/webhooks/dotfy` → 200 JSON.

- [ ] **Step 7: Netlify** — `npx netlify sites:list`; parar o site (`netlify sites:delete` só com confirmação explícita do usuário; padrão: deixar parado). Registrar no relatório.

- [ ] **Step 8: Commit** — `git commit -am "Cloudflare: Worker publicado no www; canônico ligado" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"`

---

### Task 10: Documentação e memória

**Files:**
- Modify: `docs/DEPLOY.md` (reescrever: duas publicações, ordem banco→vitrine, variáveis por plataforma, dev local), `README.md` (estrutura do monorepo), `AGENTS.md`, `docs/POS-VENDA.md` (URL do cron no domínio do Railway), `docs/DOTFY.md` (webhook no domínio do Railway)
- Modify: `docs/superpowers/plans/2026-10-30-railway-migration.md` e spec de 30/10: cabeçalho "Substituído por 2026-11-13-cloudflare-railway-split".
- Memória do assistente: atualizar `dev-server-ports` (sem netlify dev; 3002 loja, 3004 vitrine, 8787 worker) e `pinkgo-store-project` (nova hospedagem, domínio reativado, Netlify parada).

- [ ] **Step 1: Escrever as docs conforme a lista.**
- [ ] **Step 2: Conferir comandos citados** — rodar cada comando de `docs/DEPLOY.md` que não seja de deploy (`npm run dev`, `npm test`, `npm run build -w apps/vitrine`). Expected: funcionam como descritos.
- [ ] **Step 3: Commit** — `git add -A && git commit -m "Docs: publicação em Cloudflare + Railway, dev local do monorepo" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"`
- [ ] **Step 4: Merge** — seguir superpowers:finishing-a-development-branch (merge em `master`, sem apagar a branch até o usuário confirmar o site no ar).
