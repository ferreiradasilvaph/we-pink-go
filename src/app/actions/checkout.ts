"use server";

import { redirect } from "next/navigation";
import { checkoutSchema, type CheckoutFieldErrors } from "@/lib/validation";
import { createOrderWithCheckout } from "@/lib/orders";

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
    const result = await createOrderWithCheckout(parsed.data);
    checkoutUrl = result.checkoutUrl;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Não foi possível iniciar o pagamento.";
    return { errors: { form: message }, values };
  }

  redirect(checkoutUrl);
}
