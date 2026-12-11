import Link from "next/link";
import type { Category } from "../../lib/types";
import { CartButton } from "../cart/CartButton";
import { SearchForm } from "./SearchForm";
import { MobileNav } from "./MobileNav";
import { Logo } from "./Logo";
import { BrandLink } from "./BrandLink";

export function Header({ categories, storeName }: { categories: Category[]; storeName: string }) {
  return (
    <header className="sticky top-0 z-40 bg-rosewater/90 backdrop-blur border-b border-pink-soft">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex items-center gap-4 h-16 sm:h-20 md:grid md:grid-cols-[1fr_minmax(0,36rem)_1fr]">
          <MobileNav categories={categories} />

          <BrandLink className="flex items-center gap-2 shrink-0 md:justify-self-start" ariaLabel={`${storeName} — início`}>
            <Logo />
          </BrandLink>

          <div className="hidden md:block w-full">
            <SearchForm />
          </div>

          <div className="ml-auto flex items-center gap-1 md:justify-self-end">
            <Link
              href="/pedido/consultar"
              className="hidden sm:inline-flex items-center px-3 h-10 rounded-full text-[15px] font-medium tracking-wide font-nav hover:bg-blush"
            >
              Meus pedidos
            </Link>
            <CartButton />
          </div>
        </div>

        {/* Centralizado e com quebra de linha: novas categorias entram sozinhas, sem rolagem lateral. */}
        <nav
          className="hidden md:flex flex-wrap items-center justify-center gap-x-1 gap-y-1 pb-3 font-nav"
          aria-label="Categorias"
        >
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/categoria/${c.slug}`}
              className="px-3.5 py-1.5 rounded-full text-[15px] font-medium tracking-wide whitespace-nowrap transition-colors hover:bg-pink hover:text-white"
            >
              {c.name}
            </Link>
          ))}
          <Link
            href="/produtos?sort=desconto"
            className="px-3.5 py-1.5 rounded-full text-[15px] font-semibold tracking-wide text-pink-deep whitespace-nowrap hover:bg-blush"
          >
            Maiores descontos
          </Link>
        </nav>

        <div className="md:hidden pb-3">
          <SearchForm />
        </div>
      </div>
    </header>
  );
}
