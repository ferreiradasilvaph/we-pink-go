# Migração da PinkGo: Netlify → Railway (site + banco)

Data: 2026-10-30 · Status: **substituído em 2026-11-13** por `2026-11-13-cloudflare-railway-split-design.md` (decisões sobre banco/migrations/cópia de dados continuam referenciadas lá)

> Decisão do usuário: o redirecionamento da raiz `we-pink-rosa.com.br` via Netlify é aceito como quebra-galho temporário, ciente de que pode parar de funcionar (suspensão do time ou falha na renovação do certificado em ~90 dias). A solução durável (DNS na Cloudflare) foi recusada por ora.

## Intenção e porquê

A loja PinkGo (Next.js 16 + Prisma 6 + Postgres) está hoje na Netlify (site e Netlify DB/Neon). No plano Free a Netlify injeta um selo "Powered by Netlify" em todas as páginas e, em 2026-10-30, o time estava com deploys de produção pausados por falta de créditos. O usuário decidiu mudar **site e banco** para o Railway e manter a loja em **www.we-pink-rosa.com.br**.

## Objetivos

1. Site e Postgres rodando no Railway, em um único projeto.
2. Sem selo de terceiros; deploys sob controle do usuário.
3. `www.we-pink-rosa.com.br` servindo a loja com HTTPS.
4. Fluxo de publicação tão simples quanto o atual (um comando).
5. Desenvolvimento local mais simples do que hoje (sem `netlify dev`).

## Não-objetivos

- Não migrar o DNS para a Cloudflare nem usar a Vercel (já descartada pelo usuário).
- Não mexer no adaptador Dotfy, no design ou no catálogo.
- Não apagar o site/time da Netlify (ver "Domínio raiz").

## Anti-objetivos (o que seria falha mesmo funcionando)

- Perder catálogo, fotos ou variáveis de ambiente (ADMIN_TOKEN, segredo do webhook) na troca.
- Ficar com dois caminhos de migration (Netlify SQL + Prisma) coexistindo.
- Deixar `we-pink-rosa.com.br` (raiz) retornando erro.

## Restrições

- Railway só aceita domínio customizado por CNAME; o DNS fica no registro.br, que não suporta CNAME/ALIAS na raiz. Por isso o canônico passa a ser `www`.
- `railway login` é interativo: o usuário precisa rodar `! railway login` quando solicitado. O CLI (v5.57) já está instalado.
- Não há `pg_dump`/`psql` na máquina. Qualquer cópia de dados é feita em Node/Prisma.
- Deploys de produção na Netlify estão pausados: nada pode ser republicado lá.
- As migrations SQL atuais vivem em `netlify/database/migrations/<timestamp>_<nome>/migration.sql` (schema + catálogo idempotente). Não existe `prisma/migrations/`.
- `NEXT_PUBLIC_*` são embutidas no build: precisam existir no Railway antes do primeiro build.
- Custo: plano Hobby do Railway (US$ 5/mês com US$ 5 de uso inclusos). Decisão do usuário ao aceitar a migração.

## Decisões tomadas

### Infra no Railway
- Um projeto Railway (`we-pink-go`) com dois serviços: **web** (Next.js) e **Postgres** (plugin oficial).
- Web recebe `DATABASE_URL` como referência `${{Postgres.DATABASE_URL}}` (rede privada). A `DATABASE_PUBLIC_URL` do plugin é usada só para dev local e cópia de dados.
- Build pelo Railpack (detecção automática): `npm ci` → `npm run build` (`prisma generate && next build`) → `npm start`. `next start` respeita `PORT` automaticamente.
- Node 22 fixado via `"engines": { "node": "22.x" }` no package.json (mesma versão usada na Netlify).
- **Pre-deploy command** no serviço web: `npx prisma migrate deploy` (roda antes de cada deploy, com o mesmo `DATABASE_URL`).
- Publicação: `railway up` a partir da pasta do projeto (mesmo papel do antigo `netlify deploy --build --prod`). Se houver remoto GitHub, conectar o repositório ao serviço é opcional e fica a critério do usuário depois.

### Código
- `prisma/schema.prisma`: `binaryTargets = ["native", "debian-openssl-3.0.x"]` (Railpack é Debian). Remover o alvo rhel.
- `src/lib/prisma.ts`: usar apenas `DATABASE_URL` (remover a preferência por `NETLIFY_DATABASE_URL`/`NETLIFY_DB_URL`).
- Migrations: mover as pastas de `netlify/database/migrations/` para `prisma/migrations/` sem renomear (o formato `<timestamp>_<nome>/migration.sql` já é o do Prisma). Adicionar `prisma/migrations/migration_lock.toml` com `provider = "postgresql"`.
- `scripts/generate-seed-sql.ts`: passar a gravar em `prisma/migrations/`.
- Remover: `netlify.toml`, a pasta `netlify/`, a dependência `@netlify/database`, a env `PRISMA_CLI_BINARY_TARGETS` e a linha `.netlify` do `.gitignore`.
- `.env.example`: documentar `DATABASE_URL` apontando para a URL pública do Postgres do Railway em dev.
- Nenhuma mudança em páginas, componentes ou no adaptador Dotfy.

### Variáveis de ambiente no Railway (serviço web)
Copiar da Netlify (`netlify env:get NOME --context production`) os valores de: `ADMIN_TOKEN`, `DEFAULT_SHIPPING_CENTS`, `FREE_SHIPPING_THRESHOLD_CENTS`, `DOTFY_MODE`, `DOTFY_SIGNATURE_HEADER`, `DOTFY_WEBHOOK_SECRET`, `NEXT_PUBLIC_STORE_NAME`. Definir `NEXT_PUBLIC_SITE_URL=https://www.we-pink-rosa.com.br`. `DOTFY_API_URL`, `DOTFY_API_KEY`, `DOTFY_CHECKOUT_PATH`, `DOTFY_CHECKOUT_LINK` ficam vazias (modo sandbox). Não repetir valores no chat.

### Dados
- Schema e catálogo entram pelas migrations (`prisma migrate deploy`), que são idempotentes.
- Pedidos, pagamentos, itens e log de webhooks: **minha decisão** é copiá-los se for possível obter a URL de leitura do banco Netlify (tentar `netlify env:get NETLIFY_DATABASE_URL --context production` e, em seguida, o painel/CLI do Netlify DB). Cópia via script `scripts/copy-db.ts` com dois `PrismaClient` (origem e destino), na ordem Category → Product → Order → OrderItem → Payment → WebhookEvent, usando upsert por id. Se a URL de origem não estiver acessível, a cópia é pulada e isso é informado ao usuário: hoje só existem pedidos de teste do sandbox (sem conta Dotfy).

### Domínio
- No Railway: domínio customizado `www.we-pink-rosa.com.br` no serviço web. O Railway informa o alvo do CNAME.
- No registro.br (feito pelo usuário, com instruções exatas): trocar o CNAME `www` de `we-pink-rosa.netlify.app` para o alvo do Railway. O registro A da raiz (`75.2.60.5`, Netlify) **permanece**.
- **Domínio raiz (minha decisão):** manter o site da Netlify vivo apenas como redirecionador. Em Domain management da Netlify, definir `www.we-pink-rosa.com.br` como *primary domain*; a Netlify responde 301 da raiz para o `www` na borda, sem precisar de deploy. Se isso não funcionar por alguma restrição do plano, o fallback é deixar a raiz servindo a versão antiga na Netlify (continua no ar, com o selo) até o usuário decidir mover o DNS.
- `NEXT_PUBLIC_SITE_URL` passa a usar `www`; a URL do webhook Dotfy (quando houver conta) será `https://www.we-pink-rosa.com.br/api/webhooks/dotfy`.

### Dev local
- Dev **não** compartilha o banco de produção (minha decisão, após revisão): no mesmo Postgres do Railway é criado um segundo database, `pinkgo_dev` (`CREATE DATABASE pinkgo_dev`, sem custo extra). O `.env` local aponta `DATABASE_URL` para a URL pública com `/pinkgo_dev` no final; as migrations são aplicadas nele com `npx prisma migrate deploy`.
- `npm run dev` volta a bastar (porta 3002, como hoje; 3000/3001/3100 são de outros serviços).
- Os scripts `db:reset` e `db:migrate` continuam existindo, mas o README/DEPLOY passam a avisar que agem sobre o banco apontado pelo `.env`; o `.env` nunca deve apontar para o database de produção.

### Cabeçalhos de privacidade
- Os headers hoje em `netlify.toml` (`X-Robots-Tag: noindex` e `Referrer-Policy: no-referrer` em `/admin/*` e `/pedido/*`) são portados para `headers()` em `next.config.ts` antes de o arquivo da Netlify ser removido. Sem isso, páginas de pedido com token na URL ficariam indexáveis.

### Segredos que não puderem ser lidos da Netlify
- Se `netlify env:get` não devolver algum valor de produção, gerar um novo (`ADMIN_TOKEN`, `DOTFY_WEBHOOK_SECRET`) e avisar o usuário no relatório final. O segredo do webhook é só do sandbox (não há conta Dotfy cadastrada), então não há dependência externa.

### Docs e memória
- Reescrever `docs/DEPLOY.md` para o Railway (publicar, alterar catálogo, alterar schema, variáveis, domínio, logs). Atualizar as seções "Produção" e "Rodando" do README.
- Atualizar as memórias `pinkgo-store-project` e `dev-server-ports` (o fluxo `netlify dev` deixa de existir).

## Sequência e verificação

1. Mudanças de código/migrations (verificar com `npm run typecheck`, `npm run build` local, `npx prisma migrate deploy` contra o Postgres do Railway).
2. Usuário roda `! railway login`. Criar projeto, Postgres, serviço web, variáveis, pre-deploy command.
3. `railway up`; smoke no domínio `*.up.railway.app`: home 200 com produtos, `/produtos`, `/admin/pedidos` com login, fluxo de checkout sandbox até `/pedido/[id]` pago.
4. Cópia de dados (se possível) e conferência de contagens origem × destino.
5. Domínio no Railway + CNAME no registro.br; aguardar HTTPS; smoke em `https://www.we-pink-rosa.com.br`.
6. Primary domain na Netlify = www; verificar `curl -I https://we-pink-rosa.com.br` → 301 para www.
7. Commit das mudanças; docs; memória.

## Fica a critério de quem constrói

- Nome exato do projeto/serviço no Railway e se usa `railway.json` caso a detecção automática falhe.
- Como estruturar `copy-db.ts` (transações, tamanho de lote).
- Ordem exata dos comandos do CLI do Railway e como obter o alvo do CNAME.
