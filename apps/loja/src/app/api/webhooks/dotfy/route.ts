import { NextResponse } from "next/server";
import { verifySignature } from "@/lib/dotfy";
import { processWebhookEvent } from "@/lib/orders";

/**
 * Webhook da Dotfy.
 * Cadastre em: {NEXT_PUBLIC_SITE_URL}/api/webhooks/dotfy
 * A assinatura HMAC-SHA256 do corpo bruto deve vir no header DOTFY_SIGNATURE_HEADER.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const headerName = process.env.DOTFY_SIGNATURE_HEADER ?? "x-dotfy-signature";
  const signature = req.headers.get(headerName);
  const signatureValid = verifySignature(raw, signature);

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const result = await processWebhookEvent(payload, signatureValid);

  if (!result.ok) {
    const status = result.error === "Assinatura inválida" ? 401 : 422;
    return NextResponse.json({ received: true, ...result }, { status });
  }
  return NextResponse.json({ received: true, ...result });
}

export async function GET() {
  return NextResponse.json({ ok: true, provider: "dotfy", hint: "Use POST para enviar eventos." });
}
