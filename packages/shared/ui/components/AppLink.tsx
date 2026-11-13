"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { useApp } from "../lib/app-context";

/** Prefixos servidos pela loja (Railway). Tudo o mais é vitrine (estático). Igual ao Worker. */
export const LOJA_PREFIXES = ["/checkout", "/pedido", "/admin", "/api", "/loja-assets"] as const;

export function isLojaPath(href: string): boolean {
  const path = href.split(/[?#]/)[0];
  return LOJA_PREFIXES.some((p) => path === p || path.startsWith(p + "/"));
}

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  children?: ReactNode;
  prefetch?: boolean;
};

/**
 * Link que sabe em qual app está: dentro do mesmo app usa next/link (SPA); quando o destino é o
 * outro app (vitrine <-> loja) usa <a> comum, para o roteador do Next não tentar buscar RSC de
 * uma página que não é dele. Sem AppProvider, comporta-se como next/link.
 */
export function AppLink({ href, prefetch, children, ...rest }: Props) {
  const app = useApp();
  const external = /^https?:\/\//i.test(href);
  const toLoja = isLojaPath(href);
  const cross = app === "vitrine" ? toLoja : app === "loja" ? !toLoja : false;
  if (external || cross) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} prefetch={prefetch} {...rest}>
      {children}
    </Link>
  );
}

/** Alias explícito para links que sempre cruzam de app (ex.: "Finalizar compra"). */
export const CrossAppLink = AppLink;
