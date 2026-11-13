# Migração Netlify → Railway — Plano de Implementação

> **Substituído em 2026-11-13** por `2026-11-13-cloudflare-railway-split.md` (vitrine no Cloudflare + loja no Railway). Mantido só como histórico; não executar.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Colocar site Next.js e Postgres da PinkGo no Railway, servindo `https://www.we-pink-rosa.com.br`, e remover toda dependência da Netlify do repositório.

**Architecture:** Um projeto Railway com serviço `web` (Next.js, build Railpack, `railway up` a partir da pasta local) e plugin `Postgres`. Migrations passam a ser Prisma (`prisma/migrations/`) aplicadas por pre-deploy command. Dev local usa um segundo database (`pinkgo_dev`) no mesmo Postgres. A Netlify fica viva só para redirecionar a raiz do domínio para `www`.

**Tech Stack:** Next.js 16.4, Prisma 6.19, Postgres (Railway), Railway CLI 5.57, Netlify CLI 27 (somente leitura de env/domínio), Node 22 em produção.

**Spec:** `docs/superpowers/specs/2026-10-30-railway-migration-design.md`

## Global Constraints

- Nunca imprimir valores de segredos (`ADMIN_TOKEN`, `DOTFY_WEBHOOK_SECRET`, URLs de banco com senha) no chat ou em commits. `.env*` é gitignored.
- Portas 3000, 3001 e 3100 são de outros serviços; dev local usa 3002.
- Antes de `npx prisma generate` ou `npm run build` local, matar qualquer processo em 3002/3003 (Windows: EPERM ao renomear `query_engine-windows.dll.node`).
- Não há `pg_dump`/`psql`; SQL ad hoc roda via `npx prisma db execute`.
- Não republicar nada na Netlify (deploys pausados); só API/CLI de configuração.
- `railway login` já foi iniciado pelo usuário; se `railway whoami` falhar, pedir para ele concluir no navegador.
- Não há runner de testes no repositório; cada tarefa termina com verificações por comando (saída esperada explícita).
- Sem mudanças em páginas, componentes, adaptador Dotfy ou catálogo.

## Review Focus

1. `/pedido/<id>?t=<token>` e `/admin/*` devem sair com `X-Robots-Tag: noindex` e `Referrer-Policy: no-referrer` no Railway (hoje garantido pela Netlify). → Task 1, Step 3.
2. `https://we-pink-rosa.com.br/produtos` (raiz, sem www) deve responder 301 para `https://www.we-pink-rosa.com.br/produtos`, preservando o caminho. → Task 7, Step 6.
3. HTML em produção deve referenciar `https://www.we-pink-rosa.com.br` (metadataBase/OG), não `we-pink-rosa.com.br` nem localhost: `NEXT_PUBLIC_SITE_URL` precisa existir antes do primeiro build. → Task 5, Step 4.
4. Fotos em `public/images/` devem ser servidas pelo Railway (static do Next). → Task 5, Step 4.
5. Checkout sandbox ponta a ponta no Railway: criar pedido, aprovar no sandbox, webhook assinado gravar `Payment` e marcar `PAID`. → Task 5, Step 5.

---

### Task 1: Portar cabeçalhos de privacidade para o Next

**Files:**
- Modify: `next.config.ts`
- Reference: `netlify.toml` (blocos `[[headers]]`)

**Interfaces:**
- Produces: `headers()` em `next.config.ts` cobrindo `/admin/:path*` e `/pedido/:path*` com `Referrer-Policy: no-referrer` e `X-Robots-Tag: noindex`.

- [ ] **Step 1: Verificar o estado atual contra o Next direto (porta 3003, sem Netlify no meio)**

Run: `curl -sI http://localhost:3003/pedido/consultar | grep -iE 'x-robots-tag|referrer-policy'`
Expected: nenhuma linha (os headers hoje só existem na borda da Netlify).

- [ ] **Step 2: Adicionar `async headers()` em `next.config.ts`**

Dois entries, `source: "/admin/:path*"` e `source: "/pedido/:path*"`, cada um com os dois headers acima. Manter `turbopack` e `images` como estão.

- [ ] **Step 3: Verificar**

Run: `curl -sI http://localhost:3003/pedido/consultar | grep -iE 'x-robots-tag|referrer-policy'; curl -sI http://localhost:3003/admin/pedidos | grep -ic 'x-robots-tag'; curl -sI http://localhost:3003/ajuda | grep -ic 'x-robots-tag'`
Expected: `referrer-policy: no-referrer` e `x-robots-tag: noindex` em `/pedido/consultar`; `1` para `/admin/pedidos`; `0` para `/ajuda`.

- [ ] **Step 4: Commit**

```bash
git add next.config.ts
git commit -m "Headers noindex/no-referrer de /admin e /pedido passam para o next.config"
```

---

### Task 2: Repositório sem Netlify, migrations no Prisma

**Files:**
- Move: `netlify/database/migrations/20261026223000_init_schema/` → `prisma/migrations/20261026223000_init_schema/`
- Move: `netlify/database/migrations/20261026223602_seed_catalog/` → `prisma/migrations/20261026223602_seed_catalog/`
- Create: `prisma/migrations/migration_lock.toml`
- Create: `railway.json`
- Modify: `prisma/schema.prisma` (generator), `src/lib/prisma.ts`, `scripts/generate-seed-sql.ts:6,63`, `package.json`, `.gitignore`, `.env.example`
- Delete: `netlify.toml`, `netlify/` (pasta inteira após o move)

**Interfaces:**
- Produces: `prisma/migrations/` no formato do Prisma; `railway.json` com `preDeployCommand`; `prisma` como dependência de produção (necessário para o pre-deploy rodar `npx prisma migrate deploy` na imagem final).

- [ ] **Step 1: Parar o dev server atual (netlify dev + next em 3002/3003)**

Run (PowerShell): `Get-NetTCPConnection -LocalPort 3002,3003 -State Listen | Select -Expand OwningProcess -Unique | % { Stop-Process -Id $_ -Force }`; depois `netstat -ano | findstr ":3002 :3003" | findstr LISTEN`
Expected: nenhuma linha.

- [ ] **Step 2: Mover migrations e criar o lock**

`git mv netlify/database/migrations prisma/migrations`; `prisma/migrations/migration_lock.toml` com:
```toml
# Please do not edit this file manually
provider = "postgresql"
```
Remover a pasta `netlify/` se restar vazia e `git rm netlify.toml`.

- [ ] **Step 3: Editar o código**

- `prisma/schema.prisma`: `binaryTargets = ["native", "debian-openssl-3.0.x"]`, comentário "local + Railway (Railpack/Debian)".
- `src/lib/prisma.ts`: remover `resolveDatabaseUrl`; `new PrismaClient({ log: ... })` sem `datasourceUrl` (o schema já lê `DATABASE_URL`). Atualizar o comentário.
- `scripts/generate-seed-sql.ts`: linha 6 e linha 63 passam a `prisma/migrations`.
- `package.json`: remover `@netlify/database`; mover `prisma` de `devDependencies` para `dependencies`; adicionar `"engines": { "node": "22.x" }`; `"dev": "next dev -p 3002"`.
- `.gitignore`: remover as linhas `# Local Netlify folder` e `.netlify`.
- `.env.example`: comentário do `DATABASE_URL` passa a: "Dev: database `pinkgo_dev` no Postgres do Railway (ver docs/DEPLOY.md). Nunca aponte para o database de produção." e valor `postgresql://postgres:SENHA@HOST:PORT/pinkgo_dev`.

- [ ] **Step 4: Criar `railway.json`**

```json
{
  "$schema": "https://railway.com/railway.schema.json",
  "deploy": {
    "preDeployCommand": ["npx prisma migrate deploy"],
    "startCommand": "npm start",
    "healthcheckPath": "/",
    "healthcheckTimeout": 120
  }
}
```

- [ ] **Step 5: Verificar**

Run: `npm install && npx prisma validate && npx prisma generate && npm run typecheck && grep -rn "netlify" --include=*.ts --include=*.tsx --include=*.json --include=*.toml -il . --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=docs`
Expected: validate/generate/typecheck OK; o grep lista no máximo `package-lock.json` (nenhum arquivo de código).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Remove Netlify do projeto: migrations no Prisma, config do Railway, prisma.ts só com DATABASE_URL"
```

---

### Task 3: Projeto, Postgres e variáveis no Railway

**Files:** nenhum no repositório (estado no Railway). Credenciais ficam em variáveis de shell, nunca em arquivo versionado.

**Interfaces:**
- Produces: projeto Railway `we-pink-go` linkado à pasta; serviços `web` e `Postgres`; variáveis do `web` definidas; `DATABASE_PUBLIC_URL` do Postgres disponível para as tarefas 4 e 6.

- [ ] **Step 1: Confirmar login**

Run: `railway whoami`
Expected: e-mail do usuário. Se "Unauthorized", pedir ao usuário para concluir o `railway login` no navegador e parar aqui.

- [ ] **Step 2: Criar projeto e serviços**

Run: `railway init -n we-pink-go` (workspace do usuário), `railway add -d postgres`, `railway add -s web`, `railway service web`, `railway status`
Expected: `railway status` mostra projeto `we-pink-go`, ambiente `production`, serviço `web`.

- [ ] **Step 3: Variáveis do serviço web (sem ecoar valores)**

Em bash, para cada NOME em `ADMIN_TOKEN DEFAULT_SHIPPING_CENTS FREE_SHIPPING_THRESHOLD_CENTS DOTFY_MODE DOTFY_SIGNATURE_HEADER DOTFY_WEBHOOK_SECRET NEXT_PUBLIC_STORE_NAME`: `v=$(netlify env:get NOME --context production --plain)`; se vazio e NOME for `ADMIN_TOKEN` ou `DOTFY_WEBHOOK_SECRET`, gerar com `openssl rand -hex 24` e anotar para o relatório final; então `railway variables --service web --set "NOME=$v" --skip-deploys`.
Depois: `railway variables --service web --skip-deploys --set "NEXT_PUBLIC_SITE_URL=https://www.we-pink-rosa.com.br" --set 'DATABASE_URL=${{Postgres.DATABASE_URL}}' --set "NODE_ENV=production"`.

- [ ] **Step 4: Verificar**

Run: `railway variables --service web --kv | sed -E 's/=.*/=…/' | sort`
Expected: as 10 chaves acima listadas (`DATABASE_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_STORE_NAME`, `ADMIN_TOKEN`, `DEFAULT_SHIPPING_CENTS`, `FREE_SHIPPING_THRESHOLD_CENTS`, `DOTFY_MODE`, `DOTFY_SIGNATURE_HEADER`, `DOTFY_WEBHOOK_SECRET`, `NODE_ENV`).

---

### Task 4: Database de desenvolvimento e `.env` local

**Files:**
- Modify: `.env` (não versionado)

**Interfaces:**
- Consumes: `DATABASE_PUBLIC_URL` do serviço Postgres (`railway variables --service Postgres --kv`).
- Produces: database `pinkgo_dev` com schema + catálogo; `.env` local apontando para ele.

- [ ] **Step 1: Criar o database**

`PUB=$(railway variables --service Postgres --kv | grep '^DATABASE_PUBLIC_URL=' | cut -d= -f2-)`; `echo 'CREATE DATABASE pinkgo_dev;' | npx prisma db execute --url "$PUB" --stdin`
Expected: sem erro (ou "already exists" em re-execução).

- [ ] **Step 2: Aplicar migrations no dev**

`DEV="${PUB%/*}/pinkgo_dev"`; `DATABASE_URL="$DEV" npx prisma migrate deploy`
Expected: "2 migrations found... applied".

- [ ] **Step 3: Atualizar `.env`**

Substituir a linha `DATABASE_URL=` pelo valor de `$DEV` (via `sed -i`, sem imprimir).

- [ ] **Step 4: Verificar dev local**

Run: `npm run dev` em background; `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3002/`; `curl -s http://localhost:3002/ | grep -oE '/produto/[a-z0-9-]+' | sort -u | wc -l`
Expected: `200` e contagem ≥ 10. Parar o dev server depois (vai atrapalhar o `prisma generate` do build local se ficar aberto).

---

### Task 5: Primeiro deploy e smoke no domínio do Railway

**Files:** nenhum.

**Interfaces:**
- Consumes: Task 2 (railway.json), Task 3 (variáveis).
- Produces: URL `https://<web>.up.railway.app` funcionando, banco de produção migrado.

- [ ] **Step 1: Deploy**

Run: `railway up --service web --detach`; acompanhar com `railway logs --service web --build` até "Build time" e `railway logs --service web --deployment` até ver o `prisma migrate deploy` aplicando 2 migrations e o Next "Ready".
Expected: deploy `SUCCESS` em `railway status`/`railway deployment list`. Se o pre-deploy falhar com "prisma: not found", confirmar que `prisma` está em `dependencies` (Task 2) e refazer.

- [ ] **Step 2: Gerar domínio do Railway**

Run: `railway domain --service web`
Expected: imprime `https://web-production-xxxx.up.railway.app`. Guardar em `$RW`.

- [ ] **Step 3: Smoke básico**

Run: `curl -s -o /dev/null -w "%{http_code}\n" $RW/`; `curl -s $RW/ | grep -oE '/produto/[a-z0-9-]+' | sort -u | wc -l`; `curl -s -o /dev/null -w "%{http_code}\n" $RW/produtos`; `curl -sI $RW/pedido/consultar | grep -iE 'x-robots-tag|referrer-policy'`
Expected: `200`; ≥ 10; `200`; os dois headers.

- [ ] **Step 4: Review Focus 3 e 4**

Run: `curl -s $RW/ | grep -c 'https://www.we-pink-rosa.com.br'`; `IMG=$(curl -s $RW/ | grep -oE '/images/[^"&?]+\.(jpg|webp|png)' | head -1)`; `curl -s -o /dev/null -w "%{http_code}\n" "$RW$IMG"`
Expected: contagem ≥ 1; imagem `200`.

- [ ] **Step 5: Checkout sandbox ponta a ponta (Playwright MCP)**

Navegar em `$RW`, adicionar um produto ao carrinho, "Finalizar compra", preencher o formulário com dados fictícios (CPF válido de teste, CEP real para o ViaCEP), submeter, aprovar no `/checkout/sandbox/[orderId]`, chegar em `/pedido/[id]?t=...`.
Expected: página do pedido mostra status pago. Confirmar em `/admin/pedidos` (login com `ADMIN_TOKEN` lido via `railway variables`, sem ecoar) que o pedido aparece com `Payment` e um `WebhookEvent`.

---

### Task 6: Cópia dos dados da Netlify (condicional)

**Files:**
- Create: `scripts/copy-db.ts`

**Interfaces:**
- Consumes: `SOURCE_DATABASE_URL` (Netlify/Neon), `TARGET_DATABASE_URL` (Railway, URL pública do database `railway`).
- Produces: script idempotente `npx tsx scripts/copy-db.ts` que imprime contagens origem/destino por tabela.

- [ ] **Step 1: Obter a URL de origem**

Run: `SRC=$(netlify env:get NETLIFY_DATABASE_URL --context production --plain)`; se vazio, `netlify database status --branch production` e procurar uma connection string; se nada, **pular a tarefa** e registrar no relatório final que os pedidos (todos de teste do sandbox) não foram copiados.

- [ ] **Step 2: Escrever `scripts/copy-db.ts`**

Dois `PrismaClient` (`new PrismaClient({ datasourceUrl })`). Para cada tabela na ordem `category, product, order, orderItem, payment, webhookEvent`: `findMany()` na origem e `upsert({ where: { id }, create: row, update: row })` no destino, em lotes de 100 dentro de `$transaction`. Ao final imprimir `tabela: origem=N destino=M` para as seis. Sai com código 1 se alguma contagem destino < origem.

- [ ] **Step 3: Executar e verificar**

Run: `SOURCE_DATABASE_URL="$SRC" TARGET_DATABASE_URL="$PUB" npx tsx scripts/copy-db.ts`
Expected: seis linhas com destino ≥ origem; exit 0. Reabrir `$RW/admin/pedidos` e ver os pedidos antigos.

- [ ] **Step 4: Commit**

```bash
git add scripts/copy-db.ts
git commit -m "Script de cópia de dados entre bancos Postgres (migração Netlify → Railway)"
```

---

### Task 7: Domínio `www` no Railway e redirecionamento da raiz na Netlify

**Files:** nenhum.

**Interfaces:**
- Consumes: Task 5 (deploy OK).
- Produces: `https://www.we-pink-rosa.com.br` servido pelo Railway; raiz 301 → www.

- [ ] **Step 1: Registrar o domínio no Railway**

Run: `railway domain www.we-pink-rosa.com.br --service web`
Expected: imprime o alvo do CNAME (algo como `xxxx.up.railway.app`). Guardar em `$CNAME`.

- [ ] **Step 2: Instruções ao usuário (ele edita o registro.br)**

Mensagem única: no painel do registro.br, DNS → editar zona, alterar o registro `CNAME www` de `we-pink-rosa.netlify.app` para `$CNAME`. **Não** mexer no registro `A` da raiz. Aguardar confirmação do usuário.

- [ ] **Step 3: Esperar propagação**

Run (repetir a cada ~2 min, até 60 min): `nslookup -type=CNAME www.we-pink-rosa.com.br 8.8.8.8`
Expected: canonical name = `$CNAME`.

- [ ] **Step 4: HTTPS no Railway**

Run: `curl -s -o /dev/null -w "%{http_code}\n" https://www.we-pink-rosa.com.br/`; `curl -s https://www.we-pink-rosa.com.br/ | grep -c 'scripts/hud'`
Expected: `200` (o certificado pode levar alguns minutos após a propagação); `0` (sem selo da Netlify).

- [ ] **Step 5: Raiz → www na Netlify**

Run: `netlify api updateSite --data '{"site_id":"7d822c8d-43b2-4491-8375-51988b678838","body":{"custom_domain":"www.we-pink-rosa.com.br","domain_aliases":["we-pink-rosa.com.br"]}}' | grep -E '"custom_domain"|"domain_aliases"' -A1`
Expected: `custom_domain` = www, aliases contendo a raiz.

- [ ] **Step 6: Verificar o redirecionamento (Review Focus 2)**

Run: `curl -sI https://we-pink-rosa.com.br/produtos | grep -iE '^HTTP|^location'`
Expected: `301` e `location: https://www.we-pink-rosa.com.br/produtos`. Se a Netlify não redirecionar (422 ou 200 servindo o site antigo), aplicar o fallback do spec: deixar como está e relatar.

---

### Task 8: Documentação e memória

**Files:**
- Rewrite: `docs/DEPLOY.md`
- Modify: `README.md` (seções "Rodando" e "Produção (Netlify)" → "Produção (Railway)")
- Modify (memória): `C:\Users\User\.claude\projects\C--Users-User-we-pink-go\memory\pinkgo-store-project.md`, `dev-server-ports.md`, `netlify-free-plan-badge.md`

- [ ] **Step 1: `docs/DEPLOY.md` para o Railway**

Seções: arquitetura (tabela: site Railway `web`, Postgres Railway, migrations `prisma/migrations` via pre-deploy, domínio www + raiz na Netlify como redirecionador temporário e seu risco); publicar (`git commit` + `railway up --service web`); alterar catálogo (`npx tsx scripts/generate-seed-sql.ts nome` → gera em `prisma/migrations`, testar com `npx prisma migrate deploy` no dev, `railway up`); alterar schema (`npx prisma migrate dev --name x` contra o `pinkgo_dev`, commit da migration, `railway up`); variáveis (`railway variables --service web`, tabela de nomes); domínio (CNAME www → Railway, A raiz → Netlify 75.2.60.5, aviso sobre o redirecionamento); logs (`railway logs --service web`); aviso sobre `db:reset`/`db:migrate` agirem no banco do `.env`; limites do plano Hobby.

- [ ] **Step 2: README**

"Rodando": `npm install`, copiar `.env.example`, pedir ao responsável a URL do `pinkgo_dev`, `npx prisma migrate deploy`, `npm run dev` → `http://localhost:3002`. "Produção (Railway)": link para `docs/DEPLOY.md`.

- [ ] **Step 3: Verificar**

Run: `grep -niE 'netlify dev|netlify deploy|NETLIFY_DATABASE_URL' README.md docs/DEPLOY.md docs/DOTFY.md`
Expected: nenhuma ocorrência fora de uma frase explicando o redirecionamento da raiz. `docs/DOTFY.md`: se citar a URL do webhook sem www, atualizar para `https://www.we-pink-rosa.com.br/api/webhooks/dotfy`.

- [ ] **Step 4: Memória**

Atualizar os três arquivos de memória: produção no Railway (projeto, comando de deploy, domínio www, raiz via Netlify temporário), dev local com `npm run dev` + `pinkgo_dev` (sem `netlify dev`), e a nota do selo marcada como resolvida pela migração. Ajustar as linhas correspondentes em `MEMORY.md`.

- [ ] **Step 5: Commit final**

```bash
git add -A
git commit -m "Docs: deploy e desenvolvimento local com Railway"
```
