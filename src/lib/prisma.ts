import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Em produção (Netlify) a URL do banco é injetada como NETLIFY_DATABASE_URL / NETLIFY_DB_URL.
 * Localmente usamos DATABASE_URL (.env).
 */
function resolveDatabaseUrl() {
  // Em produção a variável da Netlify vence: o build local pode carregar o DATABASE_URL do .env.
  return (
    process.env.NETLIFY_DATABASE_URL ||
    process.env.NETLIFY_DB_URL ||
    process.env.DATABASE_URL ||
    undefined
  );
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: resolveDatabaseUrl(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
