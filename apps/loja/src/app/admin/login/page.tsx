import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { adminLoginAction } from "@/app/actions/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Entrar no painel",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage(props: PageProps<"/admin/login">) {
  if (await isAdminAuthenticated()) redirect("/admin");
  const sp = await props.searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";

  return (
    <div className="mx-auto max-w-sm px-4 py-20 space-y-5">
      <h1 className="font-display font-extrabold text-3xl text-center">Área restrita</h1>
      <form action={adminLoginAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <label className="block text-sm font-semibold">
          Token de administração
          <input
            type="password"
            name="token"
            required
            autoComplete="current-password"
            className="mt-1 w-full h-12 rounded-2xl border border-pink-soft bg-white px-4 font-normal"
          />
        </label>
        {sp.erro && <p className="text-sm text-pink-deep font-semibold">Token incorreto.</p>}
        <button className="w-full h-12 rounded-full bg-pink text-white font-bold hover:bg-pink-deep">Entrar</button>
      </form>
      <p className="text-xs text-ink-soft text-center">O token é o valor de ADMIN_TOKEN nas variáveis de ambiente.</p>
    </div>
  );
}
