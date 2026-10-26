"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, adminCookieValue, safeEqual } from "@/lib/admin-auth";

export async function adminLoginAction(formData: FormData) {
  const expected = process.env.ADMIN_TOKEN ?? "";
  const given = String(formData.get("token") ?? "");
  const ok = expected.length > 0 && safeEqual(given, expected);
  if (!ok) redirect("/admin/pedidos?erro=1");

  const store = await cookies();
  store.set(ADMIN_COOKIE, adminCookieValue(expected), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: 60 * 60 * 12,
  });
  redirect("/admin/pedidos");
}

export async function adminLogoutAction() {
  const store = await cookies();
  store.delete({ name: ADMIN_COOKIE, path: "/admin" });
  redirect("/admin/pedidos");
}
