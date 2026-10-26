export const MAX_INSTALLMENTS = 6;

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

/** Parcela sem juros em N vezes (centavos, arredondado para cima). */
export function installmentCents(cents: number, n = MAX_INSTALLMENTS): number {
  return Math.ceil(cents / n);
}

export function formatInstallments(cents: number, n = MAX_INSTALLMENTS): string {
  return `${n}x de ${formatBRL(installmentCents(cents, n))} sem juros`;
}

export function discountPercent(priceCents: number, compareAtCents?: number | null): number | null {
  if (!compareAtCents || compareAtCents <= priceCents) return null;
  return Math.round((1 - priceCents / compareAtCents) * 100);
}

export function getShippingCents(subtotalCents: number): number {
  const threshold = Number(process.env.FREE_SHIPPING_THRESHOLD_CENTS ?? 19900);
  const base = Number(process.env.DEFAULT_SHIPPING_CENTS ?? 1990);
  if (threshold > 0 && subtotalCents >= threshold) return 0;
  return base;
}

export const FREE_SHIPPING_THRESHOLD_CENTS = 19900;
