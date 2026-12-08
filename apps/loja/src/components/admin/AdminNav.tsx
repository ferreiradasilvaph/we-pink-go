"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "Visão geral", exact: true },
  { href: "/admin/metricas", label: "Métricas" },
  { href: "/admin/visitas", label: "Visitas" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/clientes", label: "Clientes" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções do painel" className="flex flex-wrap gap-2">
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`h-10 px-4 inline-flex items-center rounded-full text-sm font-bold transition-colors ${
              active ? "bg-ink text-white" : "bg-white text-ink hover:bg-blush"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
