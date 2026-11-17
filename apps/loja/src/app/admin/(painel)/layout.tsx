import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { adminLogoutAction } from "@/app/actions/admin";
import { AdminNav } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Painel", template: "Admin · %s" },
  robots: { index: false, follow: false },
};

/** Todas as páginas dentro de (painel) exigem o cookie de admin; sem ele, vai para o login. */
export default async function AdminPanelLayout({ children }: LayoutProps<"/admin">) {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-display font-extrabold text-xl">
            pink<span className="text-pink">go</span> <span className="text-ink-soft font-sans text-sm font-semibold">/ painel</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <AdminNav />
          <form action={adminLogoutAction}>
            <button className="h-10 px-4 rounded-full border-2 border-ink text-sm font-bold hover:bg-blush">Sair</button>
          </form>
        </div>
      </div>
      {children}
    </div>
  );
}
