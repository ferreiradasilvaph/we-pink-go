import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/admin-auth";
import { retryFailedWebhooks } from "@/lib/postsale-dispatch";

/**
 * Reenvia webhooks de pós-venda que falharam.
 * Pensado para um cron externo: POST com header `Authorization: Bearer ADMIN_TOKEN`.
 */
export async function POST(req: Request) {
  const expected = process.env.ADMIN_TOKEN ?? "";
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || !given || !safeEqual(given, expected)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const result = await retryFailedWebhooks();
  return NextResponse.json(result);
}

export async function GET() {
  return NextResponse.json({ ok: true, hint: "POST com Authorization: Bearer ADMIN_TOKEN para reenviar." });
}
