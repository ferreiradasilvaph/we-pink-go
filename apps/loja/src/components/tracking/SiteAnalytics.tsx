"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { newId, recordSiteEvent } from "@pinkgo/shared/ui/lib/site-analytics";
import { UNTRACKED } from "./MetaPixel";

/**
 * Visitas para o painel da loja: um PageView por página aberta e o tempo em que ela ficou visível.
 * Segue as mesmas rotas do Pixel (painel e páginas com o token do pedido ficam de fora).
 */
export function SiteAnalytics() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || UNTRACKED.some((re) => re.test(pathname))) return;

    const id = newId();
    let sent = false;
    let total = 0;
    let visibleSince: number | null = document.visibilityState === "visible" ? performance.now() : null;

    // Pequena espera: descarta montagens duplicadas do React em desenvolvimento e trocas de rota instantâneas.
    const timer = setTimeout(() => {
      sent = true;
      recordSiteEvent({ t: "PageView", id, path: pathname });
    }, 300);

    const flush = () => {
      if (visibleSince !== null) {
        total += performance.now() - visibleSince;
        visibleSince = null;
      }
      if (sent && total >= 1000) recordSiteEvent({ t: "Duration", id, path: pathname, ms: Math.round(total) });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
      else visibleSince = performance.now();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(timer);
      flush();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [pathname]);

  return null;
}
