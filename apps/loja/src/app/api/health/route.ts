import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Verificação de saúde do contêiner (Coolify/Docker): responde sem tocar no banco. */
export async function GET() {
  return NextResponse.json({ ok: true });
}
