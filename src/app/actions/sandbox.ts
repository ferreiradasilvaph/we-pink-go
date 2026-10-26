"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { signPayload } from "@/lib/dotfy";
import { getOrder } from "@/lib/orders";

/**
 * Simula o que a Dotfy faria: envia um webhook assinado para a nossa própria API.
 * Só existe para o modo sandbox.
 */
export async function simulateDotfyPaymentAction(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const outcome = String(formData.get("outcome") ?? "paid"); // paid | refused | pending
  const method = String(formData.get("method") ?? "pix"); // pix | credit_card | boleto
  const installments = Number(formData.get("installments") ?? 1);

  const order = await getOrder(orderId);
  if (!order) redirect("/");

  // Origem real da requisição (porta/host atuais), para chamar o nosso próprio webhook.
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;

  const status = outcome === "paid" ? "paid" : outcome === "refused" ? "refused" : "pending";

  const payload = {
    event: `transaction.${status}`,
    data: {
      id: order.checkoutId ?? `sandbox_${order.id}`,
      status,
      amount: order.totalCents,
      payment_method: method,
      installments: method === "credit_card" ? installments : 1,
      card:
        method === "credit_card" ? { brand: "visa", last_digits: "4242" } : undefined,
      pix: method === "pix" ? { qr_code: "00020126580014BR.GOV.BCB.PIX...SANDBOX" } : undefined,
      boleto: method === "boleto" ? { url: `${origin}/checkout/sandbox/${order.id}` } : undefined,
      fee: Math.round(order.totalCents * 0.0399),
      net_amount: order.totalCents - Math.round(order.totalCents * 0.0399),
      paid_at: status === "paid" ? new Date().toISOString() : undefined,
      metadata: { orderId: order.id, orderNumber: order.number },
    },
  };

  const raw = JSON.stringify(payload);
  const headerName = process.env.DOTFY_SIGNATURE_HEADER ?? "x-dotfy-signature";

  await fetch(`${origin}/api/webhooks/dotfy`, {
    method: "POST",
    headers: { "Content-Type": "application/json", [headerName]: signPayload(raw) },
    body: raw,
    cache: "no-store",
  });

  redirect(`/pedido/${order.id}?status=${status === "paid" ? "success" : status}`);
}
