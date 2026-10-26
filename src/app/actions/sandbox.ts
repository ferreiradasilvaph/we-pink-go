"use server";

import { notFound, redirect } from "next/navigation";
import { getDotfyMode, signPayload, verifySignature } from "@/lib/dotfy";
import { getOrderForCustomer, processWebhookEvent } from "@/lib/orders";

/**
 * Simula o que a Dotfy faria: monta o evento, assina com o segredo do .env e passa
 * pelo MESMO caminho de verificação e processamento do webhook real.
 * Só existe em modo sandbox e só para quem tem o link secreto do pedido.
 */
export async function simulateDotfyPaymentAction(formData: FormData) {
  if (getDotfyMode() !== "sandbox") notFound();

  const orderId = String(formData.get("orderId") ?? "");
  const token = String(formData.get("token") ?? "");
  const outcome = String(formData.get("outcome") ?? "paid"); // paid | refused | pending
  const method = String(formData.get("method") ?? "pix"); // pix | credit_card | boleto
  const installments = Number(formData.get("installments") ?? 1);

  const order = await getOrderForCustomer(orderId, token);
  if (!order) notFound();
  if (order.status === "PAID") redirect(`/pedido/${order.id}?t=${order.accessToken}`);

  const status = outcome === "paid" ? "paid" : outcome === "refused" ? "refused" : "pending";
  const fee = Math.round(order.totalCents * 0.0399);

  const payload = {
    event: `transaction.${status}`,
    data: {
      id: order.checkoutId ?? `sandbox_${order.id}`,
      status,
      amount: order.totalCents,
      payment_method: method,
      installments: method === "credit_card" ? installments : 1,
      card: method === "credit_card" ? { brand: "visa", last_digits: "4242" } : undefined,
      pix: method === "pix" ? { qr_code: "00020126580014BR.GOV.BCB.PIX...SANDBOX" } : undefined,
      boleto: method === "boleto" ? { url: `/checkout/sandbox/${order.id}?t=${order.accessToken}` } : undefined,
      fee,
      net_amount: order.totalCents - fee,
      paid_at: status === "paid" ? new Date().toISOString() : undefined,
      metadata: { orderId: order.id, orderNumber: order.number },
    },
  };

  const raw = JSON.stringify(payload);
  const signatureValid = verifySignature(raw, signPayload(raw));
  await processWebhookEvent(JSON.parse(raw), signatureValid);

  redirect(`/pedido/${order.id}?t=${order.accessToken}&status=${status === "paid" ? "success" : status}`);
}
