// Gera prévias HTML dos e-mails transacionais com os MESMOS templates usados no envio real.
//   npm run email:preview        (dentro de apps/loja)
// Saída: apps/loja/previews/emails/ (ignorada pelo Git). Dados fictícios; nada é enviado.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildOrderConfirmationEmail,
  buildTrackingAvailableEmail,
  randomSampleTrackingCode,
  sampleEmailOrder,
  type RenderedEmail,
} from "../src/lib/email/templates";

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "previews", "emails");
const brand = {
  storeName: process.env.NEXT_PUBLIC_STORE_NAME ?? "PinkGo",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://loja.exemplo.com.br").replace(/\/$/, ""),
};
// Um código fictício diferente para cada cliente das prévias.
const tracking = () => {
  const code = randomSampleTrackingCode();
  return {
    trackingUrl: `https://rastreamento.superfrete.com/#${code}`,
    trackingCarrier: "Correios",
    trackingCode: code,
    trackingDispatched: true,
  };
};

const previews: [string, RenderedEmail][] = [
  ["1-pedido-recebido-pix-pendente", buildOrderConfirmationEmail(sampleEmailOrder(), brand)],
  ["2-pedido-pago-e-enviado", buildOrderConfirmationEmail(sampleEmailOrder({ status: "PAID", trackingDispatched: true }), brand)],
  ["3-pedido-enviado", buildTrackingAvailableEmail(sampleEmailOrder({ status: "PAID", customerName: "Camila Ferreira", number: "PG-EXEMPL2", trackingDispatched: true }), brand)],
  // Só para o caso de um dia a entrega ter rastreio online.
  ["4-pedido-enviado-com-link-de-rastreio", buildTrackingAvailableEmail(sampleEmailOrder({ status: "PAID", customerName: "Beatriz Lima", number: "PG-EXEMPL3", ...tracking() }), brand)],
];

mkdirSync(outDir, { recursive: true });
for (const [name, email] of previews) {
  writeFileSync(path.join(outDir, `${name}.html`), email.html, "utf8");
  writeFileSync(path.join(outDir, `${name}.txt`), `Assunto: ${email.subject}\n\n${email.text}\n`, "utf8");
  console.log(`${name}.html  ·  ${email.subject}`);
}
console.log(`\nPrévias em ${outDir}`);
