"use client";

import { useEffect, useMemo, useState } from "react";

/** Mesmo formato de GET /api/catalogo/disponibilidade (apps/loja). */
export type Availability = Record<string, { active: boolean; stock: number; priceCents: number }>;

/**
 * Consulta estoque/preço reais na loja para os slugs informados. Uma requisição por conjunto de
 * slugs; em falha devolve null (a página fica com os dados estáticos do catálogo).
 */
export function useAvailability(slugs: string[]): Availability | null {
  const key = useMemo(() => Array.from(new Set(slugs)).sort().join(","), [slugs]);
  const [data, setData] = useState<Availability | null>(null);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch(`/api/catalogo/disponibilidade?slugs=${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Availability>) : null))
      .then((d) => {
        if (alive && d) setData(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);

  return data;
}

type Liveable = { slug: string; stock: number; priceCents: number; active: boolean };

/** Sobrepõe estoque/preço do servidor aos dados estáticos. Produto inativo vira estoque 0 (esgotado). */
export function applyAvailability<T extends Liveable>(products: T[], av: Availability | null): T[] {
  if (!av) return products;
  return products.map((p) => {
    const live = av[p.slug];
    if (!live) return p;
    return { ...p, stock: live.active ? live.stock : 0, priceCents: live.priceCents, active: live.active };
  });
}
