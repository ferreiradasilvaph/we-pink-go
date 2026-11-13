import { Search } from "lucide-react";

export function SearchForm({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form action="/busca" role="search" className="relative">
      <label htmlFor="busca" className="sr-only">
        Buscar produtos
      </label>
      <input
        id="busca"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Buscar fragrância, sérum, kit..."
        className="w-full h-10 rounded-full bg-white border border-pink-soft pl-4 pr-11 text-sm placeholder:text-ink-soft/60 focus:border-pink"
        autoComplete="off"
      />
      <button
        type="submit"
        className="absolute right-1 top-1 size-8 rounded-full bg-pink text-white grid place-items-center hover:bg-pink-deep"
        aria-label="Buscar"
      >
        <Search className="size-4" />
      </button>
    </form>
  );
}
