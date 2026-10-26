# Deploy na Netlify (we-pink-rosa.com.br)

## Arquitetura em produção

| Peça | Onde |
|---|---|
| Site Next.js | Netlify (runtime oficial do Next.js, detectado pelo `netlify.toml`) |
| Banco Postgres | Netlify DB (Neon por baixo), provisionado com `netlify database init` |
| Migrations | Prisma: `prisma migrate deploy` roda dentro do `npm run build` |
| Fotos dos produtos | `public/images/` versionadas no git |
| Domínio | we-pink-rosa.com.br com DNS no registro.br |

## Variáveis de ambiente (Netlify → Site configuration → Environment variables)

| Nome | Valor |
|---|---|
| `DATABASE_URL` | connection string do Netlify DB (`netlify database status --show-credentials`) |
| `DATABASE_URL_UNPOOLED` | a mesma string (ou a versão direta, se houver) |
| `NEXT_PUBLIC_SITE_URL` | `https://we-pink-rosa.com.br` |
| `NEXT_PUBLIC_STORE_NAME` | `PinkGo` |
| `FREE_SHIPPING_THRESHOLD_CENTS` | `19900` |
| `DEFAULT_SHIPPING_CENTS` | `1990` |
| `ADMIN_TOKEN` | token longo e aleatório (login em `/admin/pedidos`) |
| `DOTFY_MODE` | `sandbox` até a conta Dotfy existir, depois `live` |
| `DOTFY_WEBHOOK_SECRET` | segredo aleatório (sandbox) ou o segredo do painel Dotfy (live) |
| `DOTFY_SIGNATURE_HEADER` | `x-dotfy-signature` |
| `DOTFY_API_URL`, `DOTFY_API_KEY`, `DOTFY_CHECKOUT_PATH`, `DOTFY_CHECKOUT_LINK` | só em modo live |

Comandos úteis:

```bash
netlify env:set NOME "valor"        # define uma variável
netlify env:list                    # lista (sem mostrar segredos)
```

## Publicar

```bash
netlify deploy --build --prod       # build local + publicação em produção
netlify open:site                   # abre o site
netlify logs:function               # logs das funções (SSR)
```

O build roda `prisma generate && prisma migrate deploy && next build`. Se uma migration falhar, o deploy falha e o site anterior continua no ar.

## Popular o banco de produção

Com `DATABASE_URL` do Netlify DB no `.env` local:

```bash
npm run db:seed
```

O seed é idempotente (upsert por slug): rode de novo sempre que mudar `prisma/data/catalog.ts` ou as fotos.

## Domínio no registro.br

Depois de adicionar o domínio na Netlify (Domain management → Add domain), configure no registro.br:

| Tipo | Nome | Valor |
|---|---|---|
| A | `@` (raiz) | `75.2.60.5` |
| CNAME | `www` | `<nome-do-site>.netlify.app` |

Alternativa: trocar os nameservers no registro.br pelos da Netlify DNS (mostrados em Domain management → Netlify DNS). A propagação leva de minutos a algumas horas. O certificado HTTPS é emitido automaticamente pela Netlify (Let's Encrypt) após a propagação.

## Checklist antes de divulgar

- [ ] Conta Dotfy ativa e `DOTFY_MODE=live` (sem isso o checkout é simulado e qualquer visitante "paga" sem cobrança).
- [ ] `ADMIN_TOKEN` forte e guardado em local seguro.
- [ ] Webhook `https://we-pink-rosa.com.br/api/webhooks/dotfy` cadastrado na Dotfy.
- [ ] Teste real de compra com valor baixo.
