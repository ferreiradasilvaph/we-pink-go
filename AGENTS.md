<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Estrutura do repositório (monorepo, desde 2026-11-13)

- `apps/loja`: app Next.js dinâmico (checkout, pedido, admin, APIs, webhooks) com Prisma; roda no Render (plano Free) com Postgres no Neon. Porta local 3002.
- `apps/vitrine`: site estático (catálogo) exportado para o Cloudflare (Worker + Static Assets). Porta local 3004.
- `packages/shared`: catálogo, carrinho, componentes e estilos compartilhados.
- Comandos na raiz: `npm run typecheck`, `npm run lint`, `npm test` (todos os workspaces). Detalhes em `docs/DEPLOY.md`.
