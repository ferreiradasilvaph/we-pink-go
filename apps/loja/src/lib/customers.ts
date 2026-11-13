// ----------------------------------------------------------------------------
// Clientes e leads: lógica pura (sem banco). A parte com Prisma fica em ./customers-db.ts.
// ----------------------------------------------------------------------------

export const CUSTOMER_STATUSES = ["NEW", "CONTACTED", "VIP", "BLOCKED"] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export const CUSTOMER_STATUS_LABEL: Record<CustomerStatus, string> = {
  NEW: "Novo",
  CONTACTED: "Contatado",
  VIP: "VIP",
  BLOCKED: "Bloqueado",
};

export const CUSTOMER_SOURCES = ["checkout", "newsletter"] as const;
export type CustomerSource = (typeof CUSTOMER_SOURCES)[number];

export const CUSTOMER_SOURCE_LABEL: Record<CustomerSource, string> = {
  checkout: "Compra",
  newsletter: "Cupons (rodapé)",
};

export const CUSTOMER_PAGE_SIZE = 25;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export type CustomerListParams = {
  q: string;
  status: CustomerStatus | "";
  source: CustomerSource | "";
  page: number;
  pageSize: number;
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

export function parseCustomerListParams(sp: SearchParams): CustomerListParams {
  const status = single(sp.status);
  const source = single(sp.source);
  const page = Math.max(1, Math.floor(Number(single(sp.page))) || 1);
  return {
    q: single(sp.q).trim(),
    status: (CUSTOMER_STATUSES as readonly string[]).includes(status) ? (status as CustomerStatus) : "",
    source: (CUSTOMER_SOURCES as readonly string[]).includes(source) ? (source as CustomerSource) : "",
    page,
    pageSize: CUSTOMER_PAGE_SIZE,
  };
}

/** Objeto `where` do Prisma para Customer.findMany/count. */
export function buildCustomerWhere(p: CustomerListParams) {
  const where: {
    status?: string;
    source?: string;
    OR?: Array<Record<string, { contains: string; mode?: "insensitive" }>>;
  } = {};
  if (p.status) where.status = p.status;
  if (p.source) where.source = p.source;
  if (p.q) {
    where.OR = [
      { name: { contains: p.q, mode: "insensitive" } },
      { email: { contains: p.q.toLowerCase() } },
      { phone: { contains: p.q } },
      { cpf: { contains: p.q } },
    ];
  }
  return where;
}

/** Monta a URL da lista preservando os filtros (para pílulas e paginação). */
export function customersHref(p: Partial<CustomerListParams>, base = "/admin/clientes") {
  const sp = new URLSearchParams();
  if (p.q) sp.set("q", p.q);
  if (p.status) sp.set("status", p.status);
  if (p.source) sp.set("source", p.source);
  if (p.page && p.page > 1) sp.set("page", String(p.page));
  const qs = sp.toString();
  return qs ? `${base}?${qs}` : base;
}
