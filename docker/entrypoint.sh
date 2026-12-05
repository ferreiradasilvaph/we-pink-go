#!/bin/sh
# Subida do contêiner: aplica as migrations pendentes e inicia o servidor Next.js (standalone).
# RUN_MIGRATIONS=false pula as migrations (útil se elas rodam em outro lugar).
set -e

if [ "${RUN_MIGRATIONS:-true}" != "false" ]; then
  if [ -z "$DATABASE_URL" ]; then
    echo "ERRO: DATABASE_URL não definida." >&2
    exit 1
  fi
  echo "[entrypoint] aplicando migrations (prisma migrate deploy)"
  prisma migrate deploy --schema apps/loja/prisma/schema.prisma
fi

echo "[entrypoint] iniciando a loja em ${HOSTNAME:-0.0.0.0}:${PORT:-3000}"
exec node apps/loja/server.js
