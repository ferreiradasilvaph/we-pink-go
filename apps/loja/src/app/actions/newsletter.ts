"use server";

import { newsletterSchema } from "@/lib/validation";
import { subscribeLead } from "@/lib/customers-db";

export type NewsletterState = { ok?: boolean; error?: string };

/** Campo "Receba cupons por e-mail" do rodapé. Resposta igual para e-mail novo ou repetido. */
export async function subscribeNewsletterAction(_prev: NewsletterState, formData: FormData): Promise<NewsletterState> {
  const parsed = newsletterSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    website: String(formData.get("website") ?? ""),
  });
  if (!parsed.success) {
    // Honeypot preenchido: finge sucesso e não grava nada.
    const honeypot = parsed.error.issues.some((i) => i.path[0] === "website");
    if (honeypot) return { ok: true };
    return { error: "Digite um e-mail válido." };
  }
  try {
    await subscribeLead(parsed.data.email);
  } catch (err) {
    console.error("[newsletter] falha ao salvar", err instanceof Error ? err.message : err);
    return { error: "Não deu certo agora. Tente de novo em instantes." };
  }
  return { ok: true };
}
