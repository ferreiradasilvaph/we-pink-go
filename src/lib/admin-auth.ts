import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "pg_admin";

/** Valor do cookie: hash do token, para o token em si nunca sair do servidor. */
export function adminCookieValue(token: string) {
  return createHash("sha256").update(`pinkgo-admin:${token}`).digest("hex");
}

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected) return false;
  const store = await cookies();
  const value = store.get(ADMIN_COOKIE)?.value;
  if (!value) return false;
  return safeEqual(value, adminCookieValue(expected));
}

/**
 * Use no topo de TODA página e rota do painel, além do layout: defesa em profundidade
 * (o layout não é garantia de autorização em navegações parciais do App Router).
 */
export async function requireAdminPage(): Promise<void> {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");
}
