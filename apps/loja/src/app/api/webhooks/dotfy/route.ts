import { NextResponse } from "next/server";
import { getSignatureHeader, verifySignature } from "@/lib/dotfy";
import { processWebhookEvent } from "@/lib/orders";

/**
 * Webhook da Dotfy.
 * Cadastre em: {NEXT_PUBLIC_SITE_URL}/api/webhooks/dotfy
 * A assinatura chega em X-Webhook-Signature (t=<epoch_ms>,v1=<hmac>); ver src/lib/dotfy.ts.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get(getSignatureHeader());
  const signatureValid = verifySignature(raw, signature);

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const result = await processWebhookEvent(payload, signatureValid);

  if (!result.ok) {
    // Evento que não é desta loja (outra cobrança da conta, saque, disputa): responde 2xx
    // para a Dotfy não ficar reenviando.
    if ("ignored" in result && result.ignored) {
      return NextResponse.json({ received: true, ignored: true });
    }
    const status = result.error === "Assinatura inválida" ? 401 : 422;
    return NextResponse.json({ received: true, ...result }, { status });
  }
  return NextResponse.json({ received: true, ...result });
}

export async function GET() {
  return NextResponse.json({ ok: true, provider: "dotfy", hint: "Use POST para enviar eventos." });
}
