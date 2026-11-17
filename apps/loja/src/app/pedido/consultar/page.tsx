import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";
import type { PaymentStatus } from "@/lib/dotfy";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Meus pedidos" };

export default async function LookupOrdersPage(props: PageProps<"/pedido/consultar">) {
  const sp = await props.searchParams;
  const email = (Array.isArray(sp.email) ? sp.email[0] : sp.email)?.trim().toLowerCase() ?? "";
  const cpf = (Array.isArray(sp.cpf) ? sp.cpf[0] : sp.cpf)?.replace(/\D/g, "") ?? "";
  const searched = Boolean(email && cpf.length === 11);
  const orders = searched
    ? await prisma.order.findMany({
        where: { customerEmail: { equals: email, mode: "insensitive" }, customerCpf: cpf },
        orderBy: { createdAt: "desc" },
        include: { items: true },
        take: 20,
      })
    : [];

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display font-extrabold text-4xl sm:text-5xl">Meus pedidos</h1>
        <p className="text-ink-soft mt-2">Informe o e-mail e o CPF usados na compra para ver seus pedidos.</p>
      </div>

      <form className="flex flex-wrap gap-2 max-w-xl">
        <label htmlFor="email" className="sr-only">E-mail</label>
        <input
          id="email"
          name="email"
          type="email"
          required
          defaultValue={email}
          placeholder="voce@email.com"
          className="flex-1 min-w-56 h-12 rounded-full border border-pink-soft bg-white px-4"
        />
        <label htmlFor="cpf" className="sr-only">CPF</label>
        <input
          id="cpf"
          name="cpf"
          inputMode="numeric"
          required
          defaultValue={Array.isArray(sp.cpf) ? sp.cpf[0] : sp.cpf}
          placeholder="CPF"
          className="w-44 h-12 rounded-full border border-pink-soft bg-white px-4"
        />
        <button className="h-12 px-6 rounded-full bg-pink text-white font-bold hover:bg-pink-deep">Buscar</button>
      </form>

      {searched && orders.length === 0 && (
        <p className="rounded-blob bg-white p-8 text-ink-soft">Nenhum pedido encontrado para esse e-mail e CPF.</p>
      )}
      {!searched && email && (
        <p className="rounded-blob bg-white p-8 text-ink-soft">Informe também o CPF completo (11 dígitos).</p>
      )}

      <ul className="space-y-3">
        {orders.map((o) => (
          <li key={o.id}>
            <Link href={`/pedido/${o.id}?t=${o.accessToken}`} className="flex items-center justify-between gap-4 bg-white rounded-3xl p-5 hover:shadow-card">
              <div>
                <p className="font-bold">Pedido {o.number}</p>
                <p className="text-xs text-ink-soft">
                  {new Date(o.createdAt).toLocaleDateString("pt-BR")} · {o.items.length} {o.items.length === 1 ? "item" : "itens"}
                </p>
              </div>
              <div className="text-right">
                <p className="font-extrabold text-pink-deep">{formatBRL(o.totalCents)}</p>
                <p className="text-xs">{ORDER_STATUS_LABEL[o.status as PaymentStatus]}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
