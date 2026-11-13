import Link from "next/link";
import type { Category } from "@prisma/client";
import { CartButton } from "@/components/cart/CartButton";
import { SearchForm } from "@/components/layout/SearchForm";
import { MobileNav } from "@/components/layout/MobileNav";
import { Logo } from "@/components/layout/Logo";
import { BrandLink } from "@/components/layout/BrandLink";

export function Header({ categories, storeName }: { categories: Category[]; storeName: string }) {
  return (
    <header className="sticky top-0 z-40 bg-rosewater/90 backdrop-blur border-b border-pink-soft">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex items-center gap-4 h-16 sm:h-20">
          <MobileNav categories={categories} />

          <BrandLink className="flex items-center gap-2 shrink-0" ariaLabel={`${storeName} — início`}>
            <Logo />
          </BrandLink>

          <div className="hidden md:block flex-1 max-w-xl mx-auto">
            <SearchForm />
          </div>

          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/pedido/consultar"
              className="hidden sm:inline-flex items-center px-3 h-10 rounded-full text-sm font-semibold hover:bg-blush"
            >
              Meus pedidos
            </Link>
            <CartButton />
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1 -mx-2 pb-2 overflow-x-auto no-scrollbar" aria-label="Categorias">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/categoria/${c.slug}`}
              className={`px-3 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors hover:bg-pink hover:text-white ${
                c.slug === "kits" ? "bg-gold text-ink" : c.slug === "wehot" ? "bg-ink text-white" : ""
              }`}
            >
              {c.name}
            </Link>
          ))}
          <Link
            href="/produtos?sort=desconto"
            className="ml-auto px-3 py-1.5 rounded-full text-sm font-bold text-pink-deep whitespace-nowrap hover:bg-blush"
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
