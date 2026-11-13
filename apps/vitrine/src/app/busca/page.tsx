import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchClient } from "@/components/catalog/SearchClient";

export const metadata: Metadata = { title: "Busca" };

export default function SearchPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <Suspense fallback={<h1 className="font-display font-extrabold text-4xl sm:text-5xl mb-2">Buscar</h1>}>
        <SearchClient />
      </Suspense>
    </div>
  );
}
