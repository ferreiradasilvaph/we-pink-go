"use client";

import { AppLink as Link } from "../AppLink";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Link da marca (logo "pinkgo"): sempre leva de volta ao topo da home, onde fica o hero.
 * Se já estamos na home, um <Link href="/"> comum não faz nada — o Next não reemite
 * navegação para a mesma rota — então aqui rolamos manualmente até o topo nesse caso.
 */
export function BrandLink({
  children,
  className,
  ariaLabel,
  onNavigate,
}: {
  children: ReactNode;
  className?: string;
  ariaLabel: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <Link
      href="/"
      className={className}
      aria-label={ariaLabel}
      onClick={(e) => {
        onNavigate?.();
        if (pathname === "/") {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }}
    >
      {children}
    </Link>
  );
}
