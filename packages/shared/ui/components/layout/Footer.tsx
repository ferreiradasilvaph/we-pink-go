import type { ReactNode } from "react";
import { AppLink as Link } from "../AppLink";
import type { Category } from "../../lib/types";
import { Logo } from "./Logo";
import { BrandLink } from "./BrandLink";
import { TestimonialCarousel } from "./TestimonialCarousel";

export function Footer({
  categories,
  storeName,
  newsletter,
}: {
  categories: Category[];
  storeName: string;
  /** Formulário "Receba cupons": cada app injeta o seu (server action na loja, fetch na vitrine). */
  newsletter?: ReactNode;
}) {
  return (
    <footer className="mt-24 bg-ink text-white">
      <TestimonialCarousel />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <BrandLink className="inline-flex" ariaLabel={`${storeName} — início`}>
            <Logo className="[&_span:first-child]:text-white" />
          </BrandLink>
          <p className="text-sm text-white/70 max-w-xs leading-relaxed">
            Seu único e essencial mundo rosa. Fragrâncias, hidratação e cuidados para o corpo
            com preço que cabe no bolso e cheiro que ninguém esquece.
          </p>
          {newsletter}
        </div>

        <div>
          <h3 className="font-bold mb-3">Categorias</h3>
          <ul className="space-y-2 text-sm text-white/75">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/categoria/${c.slug}`} className="hover:text-pink">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-bold mb-3">Ajuda</h3>
          <ul className="space-y-2 text-sm text-white/75">
            <li><Link href="/pedido/consultar" className="hover:text-pink">Acompanhar pedido</Link></li>
            <li><Link href="/ajuda#entrega" className="hover:text-pink">Prazos de entrega</Link></li>
            <li><Link href="/ajuda#trocas" className="hover:text-pink">Trocas e devoluções</Link></li>
            <li><Link href="/ajuda#pagamento" className="hover:text-pink">Formas de pagamento</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-bold mb-3">Pagamento</h3>
          <ul className="space-y-2 text-sm text-white/75">
            <li>Pix (aprovação imediata)</li>
            <li>Cartão em até 6x sem juros</li>
            <li>Boleto bancário</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-7xl px-4 sm:px-6 py-5 text-xs text-white/50">
          © {new Date().getFullYear()} {storeName}. Loja demonstrativa. Todos os preços em reais.
        </p>
      </div>
    </footer>
  );
}
