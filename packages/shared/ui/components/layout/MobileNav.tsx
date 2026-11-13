"use client";

import { useState } from "react";
import { AppLink as Link } from "../AppLink";
import { Menu, X } from "lucide-react";
import type { Category } from "../../lib/types";
import { Logo } from "./Logo";
import { BrandLink } from "./BrandLink";

export function MobileNav({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="size-10 grid place-items-center rounded-full hover:bg-blush"
        aria-label="Abrir menu"
      >
        <Menu className="size-5" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50">
          <button
            aria-label="Fechar menu"
            className="absolute inset-0 bg-ink/40 fade-in"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[85%] max-w-sm bg-rosewater p-5 flex flex-col gap-6 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <BrandLink ariaLabel="Início" onNavigate={() => setOpen(false)}>
                <Logo />
              </BrandLink>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="size-10 grid place-items-center rounded-full hover:bg-blush"
                aria-label="Fechar menu"
              >
                <X className="size-5" />
              </button>
            </div>

            <nav className="flex flex-col" aria-label="Categorias">
              {categories.map((c) => (
                <Link
                  key={c.id}
                  href={`/categoria/${c.slug}`}
                  onClick={() => setOpen(false)}
                  className="py-3 border-b border-pink-soft font-display font-bold text-xl"
                >
                  {c.name}
                  <span className="block text-xs font-sans font-medium text-ink-soft">{c.tagline}</span>
                </Link>
              ))}
              <Link
                href="/produtos?sort=desconto"
                onClick={() => setOpen(false)}
                className="py-3 font-bold text-pink-deep"
              >
                Maiores descontos
              </Link>
              <Link href="/pedido/consultar" onClick={() => setOpen(false)} className="py-3 font-semibold">
                Meus pedidos
              </Link>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
