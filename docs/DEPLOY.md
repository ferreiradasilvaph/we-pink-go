# Deploy na Netlify (we-pink-rosa.com.br)

Site: https://we-pink-rosa.netlify.app · Painel: https://app.netlify.com/projects/we-pink-rosa

## Arquitetura em produção

| Peça | Onde |
|---|---|
| Site Next.js | Netlify (runtime oficial do Next.js, detectado pelo `netlify.toml`) |
| Banco Postgres | Netlify DB (Neon por baixo). A Netlify injeta `NETLIFY_DATABASE_URL` nas funções; `src/lib/prisma.ts` usa essa variável em produção e `DATABASE_URL` localmente |
| Migrations | Arquivos SQL em `netlify/database/migrations/`, aplicados pela Netlify a cada deploy (antes de publicar) |
| Catálogo | Gerado como migration SQL por `scripts/generate-seed-sql.ts` a partir de `prisma/data/catalog.ts` + `public/images/` |
| Domínio | we-pink-rosa.com.br (DNS no registro.br) |

## Publicar uma nova versão

```bash
git add -A && git commit -m "..."
netlify deploy --build --prod
```

O build roda na sua máquina (`prisma generate && next build`) e sobe o resultado. O Prisma gera o engine Linux (`binaryTargets` no schema) para as funções da Netlify.

## Alterar o catálogo (produtos, preços, fotos)

1. Edite `prisma/data/catalog.ts` e/ou as pastas `public/images/id-N/`.
2. Gere uma nova migration: `npx tsx scripts/generate-seed-sql.ts atualiza_catalogo`
3. Teste localmente: `netlify database migrations apply` (usa o banco local de desenvolvimento) e `npm run dev`.
4. `netlify deploy --build --prod`

Nunca edite uma migration já aplicada: crie uma nova. O SQL gerado é idempotente (upsert por slug) e desativa produtos removidos do catálogo.

## Alterar o schema (tabelas)

1. Edite `prisma/schema.prisma` e rode `npx prisma generate`.
2. Gere o SQL da diferença a partir do schema anterior (git):
   ```bash
   git show HEAD:prisma/schema.prisma > /tmp/old.prisma
   npx prisma migrate diff --from-schema-datamodel /tmp/old.prisma --to-schema-datamodel prisma/schema.prisma --script
   ```
3. Salve a saída em `netlify/database/migrations/<AAAAMMDDHHMMSS>_<descricao>/migration.sql` e faça o deploy.

## Variáveis de ambiente (já configuradas em produção)

`netlify env:list` mostra os nomes. Para alterar: `netlify env:set NOME "valor" --context production`.

| Nome | Uso |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://we-pink-rosa.com.br` |
| `NEXT_PUBLIC_STORE_NAME` | `PinkGo` |
| `FREE_SHIPPING_THRESHOLD_CENTS`, `DEFAULT_SHIPPING_CENTS` | regras de frete |
| `ADMIN_TOKEN` | senha do painel `/admin/pedidos` (gerada aleatoriamente; veja com `netlify env:get ADMIN_TOKEN`) |
| `DOTFY_MODE` | `sandbox` até a conta Dotfy existir, depois `live` |
| `POSTSALE_WEBHOOK_URL`, `POSTSALE_WEBHOOK_SECRET` | pós-venda: URL (n8n/Make/Zapier...) que recebe o evento `order.paid` e segredo da assinatura. Vazio = desligado. Ver `docs/POS-VENDA.md` |
| `DOTFY_WEBHOOK_SECRET`, `DOTFY_SIGNATURE_HEADER` | assinatura dos webhooks |
| `DOTFY_API_URL`, `DOTFY_API_KEY`, `DOTFY_CHECKOUT_PATH`, `DOTFY_CHECKOUT_LINK` | só em modo live (ver `docs/DOTFY.md`) |

## Domínio no registro.br

O domínio já está vinculado ao site na Netlify. No painel do registro.br (DNS → editar zona), crie:

| Tipo | Nome | Valor |
|---|---|---|
| A | `we-pink-rosa.com.br` (raiz) | `75.2.60.5` |
| CNAME | `www` | `we-pink-rosa.netlify.app` |

Propagação: de minutos a algumas horas. Quando o domínio responder, a Netlify emite o certificado HTTPS automaticamente (Let's Encrypt). Acompanhe em Domain management no painel.

Alternativa: delegar o DNS para a Netlify (nameservers em Domain management → Netlify DNS) e trocar os nameservers no registro.br.

## Logs e banco

```bash
netlify logs --source functions --since 10m      # logs do servidor (SSR)
netlify database status --branch production      # migrations aplicadas em produção
netlify database connect --query "SELECT ..."    # consulta no banco LOCAL de desenvolvimento
```

Pedidos e pagamentos de produção: `/admin/pedidos` (login com o `ADMIN_TOKEN`).

## Checklist antes de divulgar

- [ ] Conta Dotfy ativa e `DOTFY_MODE=live` (sem isso o checkout é simulado e qualquer visitante "paga" sem cobrança).
- [ ] Webhook `https://we-pink-rosa.com.br/api/webhooks/dotfy` cadastrado na Dotfy.
- [ ] DNS propagado e HTTPS ativo no domínio.
- [ ] Teste real de compra com valor baixo.
