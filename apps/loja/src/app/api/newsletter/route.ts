import { NextResponse } from "next/server";
import { newsletterSchema } from "@/lib/validation";
import { subscribeLead } from "@/lib/customers-db";

/** Campo "Receba cupons" da vitrine estática (fetch). Mesma regra da server action: resposta igual para novo/repetido. */
export async function POST(req: Request) {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }
  const parsed = newsletterSchema.safeParse(payload);
  if (!parsed.success) {
    const honeypot = parsed.error.issues.some((i) => i.path[0] === "website");
    if (honeypot) return NextResponse.json({ ok: true });
    return NextResponse.json({ error: "Digite um e-mail válido." }, { status: 400 });
  }
  try {
    await subscribeLead(parsed.data.email);
  } catch (err) {
    console.error("[newsletter] falha ao salvar", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Não deu certo agora. Tente de novo em instantes." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
