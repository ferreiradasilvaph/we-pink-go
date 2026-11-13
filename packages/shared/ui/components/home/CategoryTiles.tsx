import { AppLink as Link } from "../AppLink";
import type { Category } from "../../lib/types";

const TILE_STYLE: Record<string, string> = {
  perfumaria: "bg-ink text-white",
  "body-splash": "bg-pink text-white",
  "bath-body": "bg-mint text-ink",
  "body-cream": "bg-sand text-ink",
  skincare: "bg-white text-ink",
  hair: "bg-blush text-ink",
  "roll-on": "bg-white text-ink",
  wehot: "bg-pink-deep text-white",
  kits: "bg-gold text-ink",
};

export function CategoryTiles({ categories }: { categories: Category[] }) {
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6">
      <h2 className="sr-only">Categorias</h2>
      <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 lg:grid-cols-5">
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/categoria/${c.slug}`}
            className={`shrink-0 w-44 sm:w-auto rounded-blob p-5 min-h-32 flex flex-col justify-between shadow-card transition-transform hover:-translate-y-1 ${
              TILE_STYLE[c.slug] ?? "bg-white"
            }`}
          >
            <span className="font-display font-extrabold text-2xl leading-none">{c.name}</span>
            <span className="text-xs opacity-80 leading-snug">{c.tagline}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
