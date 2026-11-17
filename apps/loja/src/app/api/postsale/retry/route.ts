import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/admin-auth";
import { retryFailedWebhooks } from "@/lib/postsale-dispatch";

export const dynamic = "force-dynamic";

/**
 * Reenvia webhooks de pós-venda que falharam.
 *
 * Autorização: `Authorization: Bearer <token>`, onde o token é o `ADMIN_TOKEN` (painel, curl) ou o
 * `CRON_SECRET` (job do cron-job.org, que chama por GET a cada 10 min e de quebra mantém o Render Free acordado).
 */
function authorized(req: Request) {
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!given) return false;
  const accepted = [process.env.ADMIN_TOKEN, process.env.CRON_SECRET].filter(
    (t): t is string => Boolean(t),
  );
  return accepted.some((t) => safeEqual(given, t));
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  return NextResponse.json(await retryFailedWebhooks());
}

export async function GET(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ ok: true, hint: "Authorization: Bearer ADMIN_TOKEN (ou CRON_SECRET) para reenviar." });
  }
  return NextResponse.json(await retryFailedWebhooks());
}
