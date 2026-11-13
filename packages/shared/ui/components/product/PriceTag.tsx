import { formatBRL, formatInstallments, discountPercent } from "../../lib/money";

export function PriceTag({
  priceCents,
  compareAtPriceCents,
  size = "sm",
}: {
  priceCents: number;
  compareAtPriceCents?: number | null;
  size?: "sm" | "lg";
}) {
  const hasDiscount = !!compareAtPriceCents && compareAtPriceCents > priceCents;
  return (
    <div>
      {hasDiscount && (
        <p className={`text-ink-soft line-through ${size === "lg" ? "text-base" : "text-xs"}`}>
          {formatBRL(compareAtPriceCents!)}
        </p>
      )}
      <p
        className={`font-display font-extrabold text-pink-deep leading-none ${
          size === "lg" ? "text-4xl" : "text-xl"
        }`}
      >
        {formatBRL(priceCents)}
      </p>
      <p className={`text-ink-soft ${size === "lg" ? "text-sm mt-1" : "text-[11px]"}`}>
        {formatInstallments(priceCents)}
      </p>
    </div>
  );
}

export function DiscountSticker({
  priceCents,
  compareAtPriceCents,
  className = "",
}: {
  priceCents: number;
  compareAtPriceCents?: number | null;
  className?: string;
}) {
  const pct = discountPercent(priceCents, compareAtPriceCents);
  if (!pct) return null;
  return (
    <span className={`sticker ${className}`}>
      <span className="text-lg">-{pct}</span>
      <span className="text-xs">%</span>
    </span>
  );
}
