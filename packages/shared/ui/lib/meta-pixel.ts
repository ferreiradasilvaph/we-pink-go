/**
 * Pixel da Meta no navegador: PageView, ViewContent, AddToCart e InitiateCheckout.
 * O Purchase NÃO sai daqui: é enviado pelo servidor (API de Conversões) quando o gateway confirma o
 * pagamento (apps/loja/src/lib/meta-capi.ts).
 *
 * O ID vem de NEXT_PUBLIC_META_PIXEL_ID, embutido no JavaScript durante o build. Sem ele, tudo aqui
 * vira no-op e nenhum script da Meta é carregado.
 */

import { recordSiteEvent } from "./site-analytics";

type Fbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: Fbq;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export const META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "").trim();

export type MetaStandardEvent = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout";

let initialized = false;

/**
 * Carrega o fbevents.js e inicializa o Pixel uma única vez. Equivale ao código-base da Meta, mas SEM o
 * `fbq('track', 'PageView')` embutido: o PageView é disparado por rota em MetaPixel.tsx, para não duplicar.
 */
function ensurePixel(): Fbq | null {
  if (typeof window === "undefined" || !META_PIXEL_ID) return null;
  if (!window.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq ??= fbq;

    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
  }
  if (!initialized) {
    initialized = true;
    // Sem eventos automáticos (cliques em botões, metadados da página): só os eventos declarados no código.
    window.fbq("set", "autoConfig", false, META_PIXEL_ID);
    window.fbq("init", META_PIXEL_ID);
  }
  return window.fbq;
}

function newEventId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Envia um evento padrão ao Pixel. Nunca lança: rastreamento não pode quebrar a compra. */
export function trackMeta(event: MetaStandardEvent, params?: Record<string, unknown>) {
  // Cópia para o painel da loja (/admin/visitas). O PageView é registrado à parte, com o tempo na página.
  if (event !== "PageView") {
    const ids = Array.isArray(params?.content_ids) ? (params.content_ids as unknown[]) : [];
    recordSiteEvent({
      t: event,
      pid: ids.length === 1 ? String(ids[0]) : undefined,
      pname: typeof params?.content_name === "string" ? params.content_name : undefined,
      value: typeof params?.value === "number" ? params.value : undefined,
    });
  }
  try {
    const fbq = ensurePixel();
    if (!fbq) return;
    fbq("track", event, params ?? {}, { eventID: newEventId() });
  } catch {
    /* bloqueador de anúncios, etc. */
  }
}

/** Centavos → número em reais com duas casas (9990 → 99.9), como a Meta espera em `value`. */
export function centsToValue(cents: number) {
  return Math.round(cents) / 100;
}
