import { cache } from "react";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

/** Única fonte da URL do banco, em todos os ambientes: DATABASE_URL (Neon em produção, pinkgo_dev em dev). */
function resolveDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida. Veja apps/loja/.env.example.");
  return url;
}

/** Verdadeiro dentro do Cloudflare Workers (workerd), onde conexões não podem atravessar requisições. */
const isWorkerd = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

function createClient() {
  // Driver `pg` + adaptador (driverAdapters): roda sem o engine nativo, inclusive em Workers (TCP via
  // nodejs_compat). No workerd cada requisição ganha seu cliente e cada conexão é usada uma vez
  // (maxUses: 1), como manda a doc do OpenNext; no Node (dev/scripts) vale um singleton com pool.
  const adapter = new PrismaPg(
    isWorkerd
      ? { connectionString: resolveDatabaseUrl(), max: 1, maxUses: 1 }
      : { connectionString: resolveDatabaseUrl(), max: 5 },
  );
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Um cliente por requisição no workerd (memoizado pelo React cache); singleton no Node. */
const getPrisma = cache((): PrismaClient => {
  if (isWorkerd) return createClient();
  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
});

/**
 * `prisma` continua sendo importado como objeto em todo o código; este Proxy só resolve o cliente certo
 * no momento do uso (por requisição no Workers, singleton no Node).
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, _receiver) {
    const client = getPrisma();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
