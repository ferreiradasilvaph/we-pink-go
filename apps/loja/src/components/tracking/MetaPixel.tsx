"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackMeta, centsToValue } from "@pinkgo/shared/ui/lib/meta-pixel";

/**
 * Rotas sem Pixel: o painel e as páginas cuja URL carrega o token secreto do pedido (?t=...).
 * O Pixel envia a URL da página junto com cada evento, e esse token não deve sair da loja.
 */
export const UNTRACKED = [/^\/admin(\/|$)/, /^\/pedido\/(?!consultar)/, /^\/checkout\/sandbox(\/|$)/];

/** PageView: um por visualização de página, inclusive nas trocas de rota sem recarregar. */
export function MetaPixel() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    if (UNTRACKED.some((re) => re.test(pathname))) return;
    trackMeta("PageView");
  }, [pathname]);

  return null;
}

/** ViewContent: a página de um produto foi exibida. `id` é o ID do produto usado no carrinho e no pedido. */
export function TrackViewContent({ id, name, category, priceCents }: {
  id: string;
  name: string;
  category: string;
  priceCents: number;
}) {
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (last.current === id) return;
    last.current = id;
    trackMeta("ViewContent", {
      content_ids: [id],
      content_type: "product",
      content_name: name,
      content_category: category,
      value: centsToValue(priceCents),
      currency: "BRL",
    });
  }, [id, name, category, priceCents]);

  return null;
}
