// Regras do rastreio de entrega. Puras (sem banco), cobertas por testes.

export type TrackingInfo = {
  trackingUrl: string | null;
  trackingCarrier: string | null;
  trackingCode: string | null;
  /** O administrador confirmou que o pedido já foi enviado. */
  trackingDispatched: boolean;
};

/**
 * Valida e normaliza uma URL de rastreio: só http(s), sempre gravada em https://.
 * Devolve null se o texto não for uma URL http(s) válida.
 */
export function normalizeTrackingUrl(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".")) return null;
  url.protocol = "https:";
  return url.toString();
}

/** Links da SuperFrete: https://rastreamento.superfrete.com/#<CODIGO> */
export function isSuperfreteUrl(url: string | null): boolean {
  if (!url) return false;
  try {
    return /(^|\.)superfrete\.com$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * O cliente já pode ser avisado de que o pedido foi enviado?
 *
 * A loja entrega por transportadora própria, sem sistema de rastreio: o sinal de envio é o administrador
 * marcar "Pedido enviado" no painel. Um link de rastreio é opcional.
 * - Marcado como enviado → sim (com ou sem link).
 * - Link de rastreio salvo, sem a marcação → sim, exceto links da SuperFrete: o primeiro código dela
 *   (ex.: AE255796045BR) é provisório, ligado à etiqueta, e muda quando o objeto é postado
 *   (ex.: AP853972375BR). Etiqueta gerada não é pacote despachado.
 */
export function isTrackingReady(t: TrackingInfo): boolean {
  if (t.trackingDispatched) return true;
  if (!t.trackingUrl) return false;
  return !isSuperfreteUrl(t.trackingUrl);
}

/** Prazo informado ao cliente (o mesmo da página /ajuda). */
export const DELIVERY_WINDOW_TEXT = "de 2 a 10 dias úteis após o envio, conforme a região";
