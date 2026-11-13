import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import type { PaymentStatus } from "@/lib/dotfy";
import {
  CUSTOMER_SOURCE_LABEL,
  CUSTOMER_STATUSES,
  CUSTOMER_STATUS_LABEL,
  type CustomerSource,
  type CustomerStatus,
} from "@/lib/customers";
import { getCustomerDetail } from "@/lib/customers-db";
import { updateCustomerAction } from "@/app/actions/admin";

export const metadata: Metadata = { title: "Cliente" };

function formatCpf(cpf: string | null) {
  if (!cpf || cpf.length !== 11) return cpf ?? "—";
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

export default async function AdminCustomerPage(props: PageProps<"/admin/clientes/[id]">) {
  await requireAdminPage();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const c = await getCustomerDetail(id);
  if (!c) notFound();

  const lastAddress = c.orders[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/clientes" className="text-sm font-bold text-pink-deep hover:underline">← Clientes</Link>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl">{c.name ?? "(sem nome)"}</h1>
          <p className="text-ink-soft text-sm">
            {c.email} · {CUSTOMER_SOURCE_LABEL[c.source as CustomerSource] ?? c.source}
            {c.newsletter ? " · quer cupons" : ""} · cadastro em {c.createdAt.toLocaleDateString("pt-BR")}
          </p>
        </div>
        <div className="flex gap-2">
          {c.phone && (
            <a
              href={`https://wa.me/55${c.phone.replace(/\D/g, "").replace(/^55/, "")}`}
              target="_blank"
              rel="noreferrer"
              className="h-10 px-4 inline-flex items-center rounded-full bg-mint text-ink text-sm font-bold hover:brightness-95"
            >
              WhatsApp
            </a>
          )}
          <a href={`mailto:${c.email}`} className="h-10 px-4 inline-flex items-center rounded-full border-2 border-ink text-sm font-bold hover:bg-blush">
            E-mail
          </a>
        </div>
      </div>

      {sp.salvo && <p className="rounded-2xl bg-mint px-4 py-3 text-sm font-semibold">Alterações salvas.</p>}

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Stat label="Pedidos pagos" value={String(c.paidCount)} />
        <Stat label="Total pago" value={formatBRL(c.paidTotalCents)} />
        <Stat label="Pedidos no total" value={String(c.ordersCount)} />
        <Stat label="Último pedido" value={c.lastOrderAt ? c.lastOrderAt.toLocaleDateString("pt-BR") : "—"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <section className="space-y-3">
          <h2 className="font-display font-bold text-2xl">Pedidos</h2>
          <div className="overflow-x-auto rounded-3xl bg-white">
            <table className="w-full text-sm">
              <thead className="text-left text-ink-soft">
                <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
                  <th>Número</th><th>Itens</th><th>Total</th><th>Status</th><th>Criado</th><th>Pago em</th>
                </tr>
              </thead>
              <tbody>
                {c.orders.map((o) => (
                  <tr key={o.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60 align-top">
                    <td><Link href={`/pedido/${o.id}?t=${o.accessToken}`} className="font-bold hover:text-pink-deep">{o.number}</Link></td>
                    <td className="text-xs">
                      {o.items.map((i) => (
                        <div key={i.id}>{i.quantity}× {i.name}</div>
                      ))}
                    </td>
                    <td className="font-semibold">{formatBRL(o.totalCents)}</td>
                    <td className="text-xs font-bold">{ORDER_STATUS_LABEL[o.status as PaymentStatus]}</td>
                    <td className="text-xs text-ink-soft">{o.createdAt.toLocaleString("pt-BR")}</td>
                    <td className="text-xs text-ink-soft">{o.paidAt ? o.paidAt.toLocaleString("pt-BR") : "—"}</td>
                  </tr>
                ))}
                {c.orders.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-soft">Ainda não comprou.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="space-y-6">
          <form action={updateCustomerAction} className="bg-white rounded-3xl p-5 space-y-4">
            <input type="hidden" name="id" value={c.id} />
            <h2 className="font-display font-bold text-xl">Gerenciar</h2>
            <label className="block text-sm font-semibold">
              Status
              <select
                name="status"
                defaultValue={c.status}
                className="mt-1 w-full h-11 rounded-2xl border border-pink-soft bg-white px-3 font-normal"
              >
                {CUSTOMER_STATUSES.map((s) => (
                  <option key={s} value={s}>{CUSTOMER_STATUS_LABEL[s as CustomerStatus]}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Observações
              <textarea
                name="notes"
                defaultValue={c.notes ?? ""}
                rows={5}
                maxLength={4000}
                placeholder="Preferências, histórico de contato, ocorrências..."
                className="mt-1 w-full rounded-2xl border border-pink-soft bg-white px-3 py-2 font-normal text-sm"
              />
            </label>
            <button className="w-full h-11 rounded-full bg-pink text-white font-bold hover:bg-pink-deep">Salvar</button>
          </form>

          <div className="bg-white rounded-3xl p-5 space-y-2 text-sm">
            <h2 className="font-display font-bold text-xl">Dados</h2>
            <Row k="E-mail" v={c.email} />
            <Row k="Telefone" v={c.phone ?? "—"} />
            <Row k="CPF" v={formatCpf(c.cpf)} />
            {lastAddress && (
              <Row
                k="Último endereço"
                v={`${lastAddress.street}, ${lastAddress.streetNumber}${lastAddress.complement ? ` · ${lastAddress.complement}` : ""} · ${lastAddress.district} · ${lastAddress.city}/${lastAddress.state} · CEP ${lastAddress.zip}`}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-3xl px-5 py-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="font-display font-extrabold text-2xl tabular-nums">{value}</p>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <p>
      <span className="text-ink-soft">{k}: </span>
      <span className="font-semibold break-words">{v}</span>
    </p>
  );
}
