"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { ADMIN_COOKIE, adminCookieValue, isAdminAuthenticated, safeEqual } from "@/lib/admin-auth";
import { attemptDelivery, retryFailedWebhooks, sendTestWebhook } from "@/lib/postsale-dispatch";
import { updateCustomer } from "@/lib/customers-db";
import { CUSTOMER_STATUSES, type CustomerStatus } from "@/lib/customers";

export async function adminLoginAction(formData: FormData) {
  const expected = process.env.ADMIN_TOKEN ?? "";
  const given = String(formData.get("token") ?? "");
  const ok = expected.length > 0 && safeEqual(given, expected);
  if (!ok) redirect("/admin/login?erro=1");

  const store = await cookies();
  store.set(ADMIN_COOKIE, adminCookieValue(expected), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    // "/" e não "/admin": o export CSV vive em /api/admin/* e precisa do cookie.
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  redirect(safeAdminNext(String(formData.get("next") ?? "")));
}

export async function adminLogoutAction() {
  const store = await cookies();
  store.delete({ name: ADMIN_COOKIE, path: "/" });
  redirect("/admin/login");
}

// ---------------------------------------------------------------------------
// Pós-venda (webhooks de saída)
// ---------------------------------------------------------------------------

async function requireAdmin() {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");
}

/** Só aceita caminhos internos do painel (evita open redirect via ?next=). */
function safeAdminNext(next: string) {
  return /^\/admin(\/[A-Za-z0-9/_-]*)?(\?[A-Za-z0-9=&_%-]*)?$/.test(next) && !next.startsWith("/admin/login") ? next : "/admin";
}

function backWithMessage(msg: string): never {
  redirect(`/admin/pedidos?postsale=${encodeURIComponent(msg)}#pos-venda`);
}

export async function postsaleTestAction() {
  await requireAdmin();
  let msg: string;
  try {
    const out = await sendTestWebhook();
    msg = out.ok ? "Teste enviado com sucesso." : `Teste falhou: ${out.error}`;
  } catch (err) {
    if (isRedirectError(err)) throw err;
    msg = `Teste falhou: ${err instanceof Error ? err.message : String(err)}`;
  }
  backWithMessage(msg);
}

export async function postsaleRetryAction() {
  await requireAdmin();
  const r = await retryFailedWebhooks();
  backWithMessage("skipped" in r ? String(r.skipped) : `${r.sent} de ${r.retried} reenviado(s) com sucesso.`);
}

export async function postsaleResendAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) backWithMessage("Registro inválido.");
  const out = await attemptDelivery(id);
  backWithMessage(out.ok ? "Reenviado com sucesso." : `Reenvio falhou: ${out.error}`);
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

export async function updateCustomerAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const notes = String(formData.get("notes") ?? "").slice(0, 4000);
  if (!id || !(CUSTOMER_STATUSES as readonly string[]).includes(status)) redirect("/admin/clientes");
  await updateCustomer(id, { status: status as CustomerStatus, notes });
  redirect(`/admin/clientes/${id}?salvo=1`);
}
