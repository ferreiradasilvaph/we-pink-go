/**
 * Registro de visitas da própria loja (painel /admin/visitas). Envia para /api/track os mesmos eventos
 * do Pixel da Meta, mais o tempo na página. Independe do Pixel: funciona mesmo sem NEXT_PUBLIC_META_PIXEL_ID.
 * Nada aqui pode lançar: medir visita não pode atrapalhar a navegação nem a compra.
 */

const ENDPOINT = "/api/track";
const VISITOR_KEY = "pinkgo-vid";
const SESSION_KEY = "pinkgo-sid";

export type SiteEventType = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Duration";

export type SiteEventInput = {
  t: SiteEventType;
  /** Identificador do PageView, para depois gravar o tempo na página. */
  id?: string;
  path?: string;
  pid?: string;
  pname?: string;
  value?: number;
  ms?: number;
};

export function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

function stored(storage: Storage, key: string) {
  let v = storage.getItem(key);
  if (!v) {
    v = newId();
    storage.setItem(key, v);
  }
  return v;
}

/** Origem da visita: utm_source da URL ou o domínio externo de onde o visitante veio. */
function source() {
  const utm = new URLSearchParams(window.location.search).get("utm_source");
  if (utm) return utm.slice(0, 60);
  try {
    const host = document.referrer ? new URL(document.referrer).host : "";
    return host && host !== window.location.host ? host : "";
  } catch {
    return "";
  }
}

/** Dados de anúncio da URL de chegada: clique vindo do Facebook/Instagram (fbclid) e campanha (utm). */
function adParams() {
  const q = new URLSearchParams(window.location.search);
  return {
    fb: q.has("fbclid") ? 1 : undefined,
    camp: q.get("utm_campaign")?.slice(0, 100) || undefined,
    med: q.get("utm_medium")?.slice(0, 40) || undefined,
  };
}

export function recordSiteEvent(event: SiteEventInput) {
  try {
    if (typeof window === "undefined" || navigator.webdriver) return;
    const body = JSON.stringify({
      ...event,
      path: event.path ?? window.location.pathname,
      vid: stored(window.localStorage, VISITOR_KEY),
      sid: stored(window.sessionStorage, SESSION_KEY),
      ref: event.t === "PageView" ? source() : undefined,
      ...(event.t === "PageView" ? adParams() : {}),
    });
    if (navigator.sendBeacon?.(ENDPOINT, body)) return;
    void fetch(ENDPOINT, { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    /* armazenamento bloqueado, navegador antigo, etc. */
  }
}
