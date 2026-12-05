# Imagem de produção da loja PinkGo (Next.js standalone + Prisma), usada pelo Coolify (Build Pack: Dockerfile).
# Guia completo: docs/Guia_Deploy_Loja_Coolify.pdf
#
#   docker build -t pinkgo-loja \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://loja.exemplo.com.br \
#     --build-arg NEXT_PUBLIC_META_PIXEL_ID=2002972087101209 .
#   docker run -p 3000:3000 --env-file <arquivo com as variáveis de execução> pinkgo-loja

FROM node:24-bookworm-slim AS base
# openssl: exigido pelo engine do Prisma.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---------- dependências ----------
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/loja/package.json apps/loja/
COPY apps/loja/prisma apps/loja/prisma
COPY packages/shared/package.json packages/shared/
RUN npm ci

# ---------- build ----------
FROM deps AS builder
COPY . .

# Variáveis NEXT_PUBLIC_* são embutidas no JavaScript durante o build: mudar qualquer uma exige novo build.
# No Coolify, marque-as como "Available at Buildtime".
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_STORE_NAME=PinkGo
ARG NEXT_PUBLIC_META_PIXEL_ID
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_STORE_NAME=$NEXT_PUBLIC_STORE_NAME \
    NEXT_PUBLIC_META_PIXEL_ID=$NEXT_PUBLIC_META_PIXEL_ID

RUN test -n "$NEXT_PUBLIC_SITE_URL" \
  || (echo "ERRO: defina NEXT_PUBLIC_SITE_URL como variável de build (ex.: https://loja.exemplo.com.br)." && exit 1)
RUN npm run build
RUN node -p "require('prisma/package.json').version" > /tmp/prisma-version

# ---------- execução ----------
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# CLI do Prisma (mesma versão do projeto) só para aplicar as migrations na subida do contêiner.
COPY --from=builder /tmp/prisma-version /tmp/prisma-version
RUN npm install -g "prisma@$(cat /tmp/prisma-version)" && npm cache clean --force

COPY --from=builder --chown=node:node /app/apps/loja/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/loja/.next/static ./apps/loja/.next/static
COPY --from=builder --chown=node:node /app/apps/loja/public ./apps/loja/public
COPY --from=builder --chown=node:node /app/apps/loja/prisma ./apps/loja/prisma
COPY --chown=node:node docker/entrypoint.sh docker/retry-outbound.mjs ./

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "./entrypoint.sh"]
