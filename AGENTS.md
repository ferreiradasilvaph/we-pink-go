<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Estrutura do repositório (monorepo, app única desde 2026-11-17)

- `apps/loja`: a app Next.js inteira (catálogo estático no build + checkout, pedido, admin, APIs, webhooks) com Prisma; roda em Cloudflare Workers via OpenNext (`wrangler.jsonc`, `worker.ts`, `open-next.config.ts`) com Postgres no Neon; `npm run cf:preview` testa no workerd local. Porta local 3002 (3000/3001/3100 são de outros serviços da máquina).
- `packages/shared`: catálogo, carrinho, componentes, estilos e scripts de imagem compartilhados.
- Comandos na raiz: `npm run dev`, `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`. Detalhes em `docs/DEPLOY.md`.
