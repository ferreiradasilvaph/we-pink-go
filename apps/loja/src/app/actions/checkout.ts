"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkoutSchema, type CheckoutFieldErrors } from "@/lib/validation";
import { createOrderWithCheckout } from "@/lib/orders";
import type { MetaTrackingData } from "@/lib/meta-capi";

/**
 * Identificadores do Pixel (_fbp/_fbc), IP e navegador de quem está comprando. Ficam no pedido e seguem
 * com o Purchase enviado pelo servidor, para a Meta ligar a compra à visita.
 */
async function readTracking(): Promise<MetaTrackingData> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  const ip = (h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
  const tracking: MetaTrackingData = {
    fbp: c.get("_fbp")?.value,
    fbc: c.get("_fbc")?.value,
    ip: ip || undefined,
    userAgent: h.get("user-agent") ?? undefined,
    sourceUrl: h.get("referer") ?? undefined,
  };
  return Object.fromEntries(Object.entries(tracking).filter(([, v]) => v)) as MetaTrackingData;
}

export type CheckoutActionState = {
  errors?: CheckoutFieldErrors;
  values?: Record<string, string>;
};

export async function startCheckoutAction(
  _prev: CheckoutActionState,
  formData: FormData,
): Promise<CheckoutActionState> {
  const values = Object.fromEntries(
    [...formData.entries()].filter(([k]) => k !== "items").map(([k, v]) => [k, String(v)]),
  );

  let items: unknown = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    items = [];
  }

  const parsed = checkoutSchema.safeParse({ ...values, items });
  if (!parsed.success) {
    const errors: CheckoutFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof CheckoutFieldErrors;
      if (!errors[key]) errors[key] = issue.message;
    }
    return { errors, values };
  }

  let checkoutUrl: string;
  try {
    const result = await createOrderWithCheckout(parsed.data, await readTracking());
    checkoutUrl = result.checkoutUrl;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Não foi possível iniciar o pagamento.";
    return { errors: { form: message }, values };
  }

  redirect(checkoutUrl);
}
