import { prisma } from "@/lib/prisma";
import { isBot, parseTrackPayload } from "@/lib/site-analytics";

export const dynamic = "force-dynamic";

const MAX_BODY = 2000;

/**
 * Recebe as visitas enviadas pelo navegador (sendBeacon) e grava em SiteEvent.
 * Sempre responde 204: quem visita a loja nunca vê erro por causa da medição.
 */
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length <= MAX_BODY && !isBot(request.headers.get("user-agent"))) {
      const event = parseTrackPayload(raw);
      if (event?.kind === "duration") {
        // Só aumenta: a página pode avisar o tempo mais de uma vez (aba oculta, depois fechada).
        await prisma.$executeRaw`
          UPDATE "SiteEvent" SET "durationMs" = GREATEST(COALESCE("durationMs", 0), ${event.durationMs})
          WHERE "id" = ${event.id} AND "visitorId" = ${event.visitorId} AND "type" = 'PageView'`;
      } else if (event) {
        const { id, type, path, productId, productName, valueCents, visitorId, sessionId, referrer, fbclid, campaign, medium } =
          event;
        await prisma.siteEvent.createMany({
          data: [
            { ...(id ? { id } : {}), type, path, productId, productName, valueCents, visitorId, sessionId, referrer, fbclid, campaign, medium },
          ],
          skipDuplicates: true,
        });
      }
    }
  } catch (err) {
    console.error("[track] falha ao gravar visita", err instanceof Error ? err.message : err);
  }
  return new Response(null, { status: 204 });
}
