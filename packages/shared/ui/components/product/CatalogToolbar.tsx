import { AppLink as Link } from "../AppLink";
import type { Category } from "../../lib/types";

const SORTS: { value: string; label: string }[] = [
  { value: "relevancia", label: "Relevância" },
  { value: "desconto", label: "Maior desconto" },
  { value: "menor-preco", label: "Menor preço" },
  { value: "maior-preco", label: "Maior preço" },
  { value: "novidades", label: "Novidades" },
];

export function CatalogToolbar({
  basePath,
  categories,
  current,
  count,
}: {
  basePath: string;
  categories?: Category[];
  current: { sort?: string; category?: string; gender?: string; q?: string };
  count: number;
}) {
  const build = (patch: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { ...current, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <div className="space-y-3 mb-6">
      {categories && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
          <Link
            href={build({ category: undefined })}
            className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-semibold ${
              !current.category ? "bg-ink text-white" : "bg-white hover:bg-blush"
            }`}
          >
            Tudo
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={build({ category: c.slug })}
              className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-semibold ${
                current.category === c.slug ? "bg-ink text-white" : "bg-white hover:bg-blush"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-soft mr-2">
          {count} {count === 1 ? "produto" : "produtos"}
        </span>
        {SORTS.map((s) => (
          <Link
            key={s.value}
            href={build({ sort: s.value })}
            className={`px-3 py-1 rounded-full font-semibold ${
              (current.sort ?? "relevancia") === s.value
                ? "bg-pink text-white"
                : "text-ink-soft hover:bg-blush"
            }`}
          >
            {s.label}
          </Link>
        ))}
        <span className="mx-1 text-pink-soft">|</span>
        {[
          ["", "Todos"],
          ["feminino", "Feminino"],
          ["masculino", "Masculino"],
          ["kids", "Kids"],
        ].map(([v, l]) => (
          <Link
            key={v}
            href={build({ gender: v || undefined })}
            className={`px-3 py-1 rounded-full font-semibold ${
              (current.gender ?? "") === v ? "bg-ink text-white" : "text-ink-soft hover:bg-blush"
            }`}
          >
            {l}
          </Link>
        ))}
      </div>
    </div>
  );
}
