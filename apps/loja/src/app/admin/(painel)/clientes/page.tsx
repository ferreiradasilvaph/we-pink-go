import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-auth";
import type { ReactNode } from "react";
import Link from "next/link";
import { formatBRL } from "@pinkgo/shared/ui/lib/money";
import {
  customersHref,
  parseCustomerListParams,
  CUSTOMER_SOURCES,
  CUSTOMER_SOURCE_LABEL,
  CUSTOMER_STATUSES,
  CUSTOMER_STATUS_LABEL,
  type CustomerSource,
  type CustomerStatus,
} from "@/lib/customers";
import { customerStats, listCustomers } from "@/lib/customers-db";

export const metadata: Metadata = { title: "Clientes" };

const STATUS_TONE: Record<CustomerStatus, string> = {
  NEW: "bg-sand",
  CONTACTED: "bg-blush text-pink-deep",
  VIP: "bg-gold/40",
  BLOCKED: "bg-ink text-white",
};

export default async function AdminCustomersPage(props: PageProps<"/admin/clientes">) {
  await requireAdminPage();
  const params = parseCustomerListParams(await props.searchParams);
  const [{ items, total, pages }, stats] = await Promise.all([listCustomers(params), customerStats()]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl">Clientes</h1>
          <p className="text-ink-soft text-sm">Quem comprou e quem deixou o e-mail para receber cupons.</p>
        </div>
        <a
          href="/api/admin/clientes/export"
          className="h-10 px-4 inline-flex items-center rounded-full border-2 border-ink text-sm font-bold hover:bg-blush"
        >
          Exportar CSV
        </a>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <Stat label="Total" value={stats.total} />
        <Stat label="Com compra paga" value={stats.buyers} />
        <Stat label="Querem cupons" value={stats.leads} />
        <Stat label="VIP" value={stats.vip} />
        <Stat label="Bloqueados" value={stats.blocked} />
      </div>

      <form method="get" className="flex flex-wrap gap-2 items-center">
        {params.status && <input type="hidden" name="status" value={params.status} />}
        {params.source && <input type="hidden" name="source" value={params.source} />}
        <label htmlFor="q" className="sr-only">Buscar</label>
        <input
          id="q"
          name="q"
          defaultValue={params.q}
          placeholder="Nome, e-mail, telefone ou CPF"
          className="h-11 w-full sm:w-80 rounded-full border border-pink-soft bg-white px-4 text-sm"
        />
        <button className="h-11 px-5 rounded-full bg-pink text-white text-sm font-bold hover:bg-pink-deep">Buscar</button>
        {params.q && (
          <Link href={customersHref({ ...params, q: "", page: 1 })} className="text-sm font-semibold text-ink-soft hover:text-pink-deep">
            Limpar busca
          </Link>
        )}
      </form>

      <div className="flex flex-wrap gap-2">
        <Pill href={customersHref({ ...params, status: "", page: 1 })} active={!params.status}>Todos</Pill>
        {CUSTOMER_STATUSES.map((s) => (
          <Pill key={s} href={customersHref({ ...params, status: s, page: 1 })} active={params.status === s}>
            {CUSTOMER_STATUS_LABEL[s]}
          </Pill>
        ))}
        <span className="w-px bg-pink-soft mx-1" aria-hidden="true" />
        <Pill href={customersHref({ ...params, source: "", page: 1 })} active={!params.source}>Qualquer origem</Pill>
        {CUSTOMER_SOURCES.map((s) => (
          <Pill key={s} href={customersHref({ ...params, source: s, page: 1 })} active={params.source === s}>
            {CUSTOMER_SOURCE_LABEL[s]}
          </Pill>
        ))}
      </div>

      <div className="overflow-x-auto rounded-3xl bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-ink-soft">
            <tr className="[&>th]:px-4 [&>th]:py-3 border-b border-pink-soft">
              <th>Cliente</th><th>Telefone</th><th>Origem</th><th>Pedidos</th><th>Total pago</th><th>Último pedido</th><th>Status</th><th>Cadastro</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="[&>td]:px-4 [&>td]:py-3 border-b border-pink-soft/60">
                <td>
                  <Link href={`/admin/clientes/${c.id}`} className="font-bold hover:text-pink-deep">
                    {c.name ?? <span className="text-ink-soft font-normal">(sem nome)</span>}
                  </Link>
                  <br /><span className="text-xs text-ink-soft">{c.email}</span>
                </td>
                <td className="text-xs">{c.phone ?? "—"}</td>
                <td className="text-xs">
                  {CUSTOMER_SOURCE_LABEL[c.source as CustomerSource] ?? c.source}
                  {c.newsletter && c.source !== "newsletter" ? " · cupons" : ""}
                </td>
                <td className="tabular-nums">{c.paidCount}{c.ordersCount > c.paidCount ? <span className="text-xs text-ink-soft"> / {c.ordersCount}</span> : null}</td>
                <td className="font-semibold tabular-nums">{formatBRL(c.paidTotalCents)}</td>
                <td className="text-xs text-ink-soft">{c.lastOrderAt ? c.lastOrderAt.toLocaleDateString("pt-BR") : "—"}</td>
                <td><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_TONE[c.status as CustomerStatus] ?? ""}`}>{CUSTOMER_STATUS_LABEL[c.status as CustomerStatus] ?? c.status}</span></td>
                <td className="text-xs text-ink-soft">{c.createdAt.toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-ink-soft">Nenhum cliente encontrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-soft">
        <span>{total} cliente{total === 1 ? "" : "s"} · página {params.page} de {pages}</span>
        <div className="flex gap-2">
          {params.page > 1 && (
            <Link href={customersHref({ ...params, page: params.page - 1 })} className="h-9 px-4 inline-flex items-center rounded-full bg-white font-bold text-ink hover:bg-blush">Anterior</Link>
          )}
          {params.page < pages && (
            <Link href={customersHref({ ...params, page: params.page + 1 })} className="h-9 px-4 inline-flex items-center rounded-full bg-white font-bold text-ink hover:bg-blush">Próxima</Link>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white rounded-3xl px-5 py-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="font-display font-extrabold text-2xl tabular-nums">{value}</p>
    </div>
  );
}

function Pill({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`h-9 px-4 inline-flex items-center rounded-full text-xs font-bold transition-colors ${
        active ? "bg-ink text-white" : "bg-white text-ink hover:bg-blush"
      }`}
    >
      {children}
    </Link>
  );
}
