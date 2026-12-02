"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** QR Code e copia-e-cola do PIX, mostrados na página do pedido enquanto aguarda pagamento. */
export function PixPayment({ brCode, qrImage }: { brCode: string; qrImage: string | null }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(brCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="bg-white rounded-blob p-6 sm:p-8 grid gap-6 sm:grid-cols-[auto_1fr] items-center">
      {qrImage && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem externa/data URI gerada pela Dotfy
        <img
          src={qrImage}
          alt="QR Code do PIX"
          width={208}
          height={208}
          className="size-52 rounded-2xl border border-pink-soft mx-auto"
        />
      )}
      <div className="min-w-0">
        <h2 className="font-display font-bold text-2xl">Pague com Pix</h2>
        <ol className="mt-2 text-sm text-ink-soft list-decimal pl-5 space-y-1">
          <li>Abra o app do seu banco e escolha pagar com Pix.</li>
          <li>Escaneie o QR Code ou cole o código abaixo.</li>
          <li>Pronto: esta página confirma o pagamento sozinha.</li>
        </ol>
        <p className="mt-4 text-xs font-mono break-all bg-blush rounded-2xl p-3 max-h-24 overflow-y-auto">
          {brCode}
        </p>
        <button
          type="button"
          onClick={copy}
          className="mt-3 inline-flex h-11 px-6 items-center gap-2 rounded-full bg-ink text-white font-bold hover:bg-pink-deep"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Código copiado" : "Copiar código Pix"}
        </button>
      </div>
    </section>
  );
}
