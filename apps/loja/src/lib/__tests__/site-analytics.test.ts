import { describe, expect, it } from "vitest";
import { formatDuration, formatRate, isBot, MAX_DURATION_MS, parseTrackPayload } from "../site-analytics";

const VID = "3f2b8c1e-aaaa-4bbb-8ccc-1234567890ab";
const SID = "9a9a9a9a-bbbb-4ccc-8ddd-abcdefabcdef";
const body = (o: Record<string, unknown>) => JSON.stringify({ vid: VID, sid: SID, ...o });

describe("visitas: validação do que chega em /api/track", () => {
  it("aceita um PageView e tira a query da URL", () => {
    const e = parseTrackPayload(body({ t: "PageView", id: VID, path: "/produto/heaven?utm_source=x&t=segredo", ref: "Instagram.com" }));
    expect(e).toMatchObject({ kind: "event", type: "PageView", id: VID, path: "/produto/heaven", referrer: "instagram.com" });
  });

  it("guarda produto e valor em centavos nos eventos de produto", () => {
    const e = parseTrackPayload(body({ t: "ViewContent", path: "/produto/heaven", pid: "p1", pname: "Heaven", value: 189.9 }));
    expect(e).toMatchObject({ type: "ViewContent", productId: "p1", productName: "Heaven", valueCents: 18990, id: null });
  });

  it("limita o tempo na página", () => {
    expect(parseTrackPayload(body({ t: "Duration", id: VID, ms: 12345.6 }))).toEqual({ kind: "duration", id: VID, visitorId: VID, durationMs: 12346 });
    expect(parseTrackPayload(body({ t: "Duration", id: VID, ms: 9e9 }))).toMatchObject({ durationMs: MAX_DURATION_MS });
    expect(parseTrackPayload(body({ t: "Duration", ms: 1000 }))).toBeNull();
  });

  it("recusa corpo inválido, tipo desconhecido e identificadores estranhos", () => {
    expect(parseTrackPayload("não é json")).toBeNull();
    expect(parseTrackPayload("[]")).toBeNull();
    expect(parseTrackPayload(body({ t: "Purchase", path: "/" }))).toBeNull();
    expect(parseTrackPayload(body({ t: "PageView", path: "https://outro.site/" }))).toBeNull();
    expect(parseTrackPayload(JSON.stringify({ t: "PageView", path: "/", vid: "x'; drop table", sid: SID }))).toBeNull();
    expect(parseTrackPayload(JSON.stringify({ t: "PageView", path: "/", vid: VID }))).toBeNull();
  });

  it("identifica robôs pelo user-agent", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1")).toBe(false);
  });

  it("formata tempo e taxa", () => {
    expect(formatDuration(83000)).toBe("1min 23s");
    expect(formatDuration(9000)).toBe("9s");
    expect(formatDuration(null)).toBe("–");
    expect(formatRate(1, 8)).toBe("12,5%");
    expect(formatRate(1, 0)).toBe("–");
  });
});
