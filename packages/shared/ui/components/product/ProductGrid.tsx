import type { Product } from "../../lib/types";
import { ProductCard } from "./ProductCard";

export function ProductGrid({ products, priorityCount = 0 }: { products: Product[]; priorityCount?: number }) {
  if (products.length === 0) {
    return (
      <div className="rounded-blob bg-white p-10 text-center">
        <p className="font-display font-bold text-2xl">Nenhum produto por aqui</p>
        <p className="text-ink-soft mt-2 text-sm">Tente outra busca ou volte para a vitrine.</p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < priorityCount} />
      ))}
    </div>
  );
}
