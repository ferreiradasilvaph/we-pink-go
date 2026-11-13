"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, type AnchorHTMLAttributes, type ReactNode } from "react";
import { useApp, type AppName } from "../lib/app-context";

/** Prefixos servidos pela loja (Railway). Tudo o mais é vitrine (estático). Igual ao Worker. */
export const LOJA_PREFIXES = ["/checkout", "/pedido", "/admin", "/api", "/loja-assets"] as const;

export function isLojaPath(href: string): boolean {
  const path = href.split(/[?#]/)[0];
  return LOJA_PREFIXES.some((p) => path === p || path.startsWith(p + "/"));
}

/** Verdadeiro quando `href` sai do app atual (ou é URL absoluta). Sem app conhecido, nunca cruza. */
export function isCrossApp(app: AppName | null, href: string): boolean {
  if (/^https?:\/\//i.test(href)) return true;
  if (!app) return false;
  const toLoja = isLojaPath(href);
  return app === "vitrine" ? toLoja : !toLoja;
}

/**
 * Navegação programática que respeita a fronteira entre apps: router.push dentro do mesmo app,
 * recarga completa (window.location) quando cruza para o outro.
 */
export function useAppNavigate() {
  const app = useApp();
  const router = useRouter();
  return useCallback(
    (href: string) => {
      if (isCrossApp(app, href)) window.location.assign(href);
      else router.push(href);
    },
    [app, router],
  );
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
  if (isCrossApp(app, href)) {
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
