import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductsClient } from "@/components/catalog/ProductsClient";

export const metadata: Metadata = { title: "Todos os produtos" };

export default function ProductsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <h1 className="font-display font-extrabold text-4xl sm:text-5xl mb-6">Todos os produtos</h1>
      <Suspense fallback={<p className="text-ink-soft">Carregando produtos...</p>}>
        <ProductsClient />
      </Suspense>
    </div>
  );
}
