// Visitas da loja: validação do que chega em /api/track. Parte pura, coberta por testes.

export const SITE_EVENT_TYPES = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout"] as const;
export type SiteEventType = (typeof SITE_EVENT_TYPES)[number];

/** Tempo máximo contado em uma página: aba esquecida aberta não distorce a média. */
export const MAX_DURATION_MS = 30 * 60 * 1000;

const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const BOT_RE = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|facebookexternalhit|curl|wget|python|node-fetch/i;

export type ParsedTrack =
  | {
      kind: "event";
      id: string | null;
      type: SiteEventType;
      path: string;
      productId: string | null;
      productName: string | null;
      valueCents: number | null;
      visitorId: string;
      sessionId: string;
      referrer: string | null;
      fbclid: boolean;
      campaign: string | null;
      medium: string | null;
    }
  | { kind: "duration"; id: string; visitorId: string; durationMs: number };

export function isBot(userAgent: string | null | undefined) {
  return !userAgent || BOT_RE.test(userAgent);
}

function text(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t || null;
}

/** Devolve o evento pronto para gravar, ou null se o corpo for inválido. */
export function parseTrackPayload(raw: string): ParsedTrack | null {
  let b: Record<string, unknown>;
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    b = v as Record<string, unknown>;
  } catch {
    return null;
  }

  const visitorId = text(b.vid, 64);
  if (!visitorId || !ID_RE.test(visitorId)) return null;
  const id = text(b.id, 64);
  if (id && !ID_RE.test(id)) return null;

  if (b.t === "Duration") {
    const ms = Number(b.ms);
    if (!id || !Number.isFinite(ms) || ms < 0) return null;
    return { kind: "duration", id, visitorId, durationMs: Math.min(MAX_DURATION_MS, Math.round(ms)) };
  }

  if (!SITE_EVENT_TYPES.includes(b.t as SiteEventType)) return null;
  const sessionId = text(b.sid, 64);
  if (!sessionId || !ID_RE.test(sessionId)) return null;
  const path = text(b.path, 200)?.split(/[?#]/)[0];
  if (!path || !path.startsWith("/")) return null;
  const value = typeof b.value === "number" && Number.isFinite(b.value) && b.value >= 0 ? b.value : null;

  return {
    kind: "event",
    id: b.t === "PageView" ? id : null,
    type: b.t as SiteEventType,
    path,
    productId: text(b.pid, 64),
    productName: text(b.pname, 120),
    valueCents: value === null ? null : Math.round(value * 100),
    visitorId,
    sessionId,
    referrer: text(b.ref, 100)?.toLowerCase() ?? null,
    fbclid: b.t === "PageView" && (b.fb === 1 || b.fb === true),
    campaign: b.t === "PageView" ? text(b.camp, 100) : null,
    medium: b.t === "PageView" ? (text(b.med, 40)?.toLowerCase() ?? null) : null,
  };
}

const META_SOURCE_RE = /^(fb|ig|facebook|instagram|meta|an|audience[_-]?network|messenger|threads)$|(^|\.)(facebook|instagram|fb|messenger|threads)\.(com|net|me)$/;

/** A origem gravada (utm_source ou domínio de onde veio) é do Facebook/Instagram? */
export function isMetaSource(referrer: string | null | undefined) {
  return !!referrer && META_SOURCE_RE.test(referrer.trim().toLowerCase());
}

/** 83000 → "1min 23s"; 9000 → "9s". */
export function formatDuration(ms: number | null | undefined) {
  if (!ms || ms < 500) return "–";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}min ${String(s % 60).padStart(2, "0")}s`;
}

/** Taxa em porcentagem com uma casa, ou "–" sem base. */
export function formatRate(part: number, whole: number) {
  return whole > 0 ? `${((part / whole) * 100).toFixed(1).replace(".", ",")}%` : "–";
}
