import { redirect } from "next/navigation";
import { getSiteUrl } from "@/lib/dotfy";

/** A home mora na vitrine (Cloudflare). Quem cair aqui pelo host do Railway vai para lá. */
export default function LojaRootPage() {
  redirect(getSiteUrl());
}
