// Templates dos e-mails transacionais. Funções puras: recebem o pedido SALVO e devolvem assunto, HTML e
// texto puro. São os mesmos templates usados no envio real, nas prévias (npm run email:preview) e nos testes.
//
// HTML para clientes de e-mail: tabelas, CSS inline, 600px, botão feito com tabela + link. Não há imagens:
// o logo é texto, então tudo continua legível com imagens bloqueadas.

import { DELIVERY_WINDOW_TEXT, isTrackingReady, type TrackingInfo } from "./tracking";

export type EmailType = "order_confirmation" | "tracking_available";

/** Subconjunto do pedido salvo usado nos e-mails. Preços e totais são os gravados no pedido. */
export type EmailOrder = TrackingInfo & {
  id: string;
  number: string;
  accessToken: string;
  status: string;
  customerName: string;
  customerEmail: string;
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  totalCents: number;
  /** Código de entrega emitido pela loja (único por pedido). Pedidos antigos não têm. */
  deliveryCode?: string | null;
  items: { name: string; volume: string; quantity: number; priceCents: number }[];
};

export type EmailBrand = { storeName: string; siteUrl: string };

export type RenderedEmail = { subject: string; html: string; text: string };

// Cores reais da loja (packages/shared/ui/styles/theme.css)
const C = {
  pink: "#ff1f8e",
  pinkDeep: "#d8006f",
  pinkSoft: "#ffd3e6",
  blush: "#ffe9f2",
  rosewater: "#fff6fa",
  ink: "#1f0a16",
  inkSoft: "#5c3a4c",
  mint: "#c8f5e4",
  sand: "#fff0d8",
  white: "#ffffff",
};
const FONT = "'Segoe UI', Helvetica, Arial, sans-serif";

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function brl(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100).replace(/ /g, " ");
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "cliente";
}

/** Estado do pagamento mostrado no e-mail. "Pagamento confirmado" só quando o gateway confirmou (PAID). */
export function paymentState(status: string): { label: string; totalLabel: string; paid: boolean } {
  if (status === "PAID") return { label: "Pagamento confirmado", totalLabel: "Total pago", paid: true };
  const label =
    status === "CANCELED" ? "Pedido cancelado"
    : status === "REFUNDED" ? "Pagamento reembolsado"
    : status === "FAILED" ? "Pagamento não aprovado"
    : "Aguardando pagamento";
  return { label, totalLabel: "Total do pedido", paid: false };
}

function orderUrl(order: EmailOrder, brand: EmailBrand) {
  return `${brand.siteUrl.replace(/\/$/, "")}/pedido/${order.id}?t=${order.accessToken}`;
}

// ----------------------------------------------------------------------------
// Blocos de HTML
// ----------------------------------------------------------------------------

function button(label: string, href: string, bg = C.pink) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
  <tr>
    <td align="center" bgcolor="${bg}" style="border-radius:999px;background-color:${bg};">
      <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:16px;font-weight:bold;line-height:20px;color:${C.white};text-decoration:none;border-radius:999px;">${esc(label)}</a>
    </td>
  </tr>
</table>`;
}

function trackingDetails(order: EmailOrder) {
  const rows: string[] = [];
  if (order.trackingCarrier) rows.push(`Transportadora: <strong>${esc(order.trackingCarrier)}</strong>`);
  if (order.trackingCode) rows.push(`Código de rastreio: <strong>${esc(order.trackingCode)}</strong>`);
  if (rows.length === 0) return "";
  return `<p style="margin:14px 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.inkSoft};text-align:center;">${rows.join("<br>")}</p>`;
}

function layout(opts: { brand: EmailBrand; title: string; preheader: string; body: string }) {
  const { brand } = opts;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${C.rosewater};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.rosewater};font-size:1px;line-height:1px;">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.rosewater}" style="background-color:${C.rosewater};">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
        <tr>
          <td align="center" style="padding:8px 0 20px;">
            <a href="${esc(brand.siteUrl)}" target="_blank" style="font-family:${FONT};font-size:30px;font-weight:800;letter-spacing:-0.5px;line-height:34px;text-decoration:none;color:${C.ink};">pink<span style="color:${C.pink};">go</span></a>
          </td>
        </tr>
        <tr>
          <td bgcolor="${C.white}" style="background-color:${C.white};border-radius:24px;padding:28px 24px;">
${opts.body}
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:20px 12px 8px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.inkSoft};">
            Você recebeu este e-mail porque fez um pedido na ${esc(brand.storeName)}.<br>
            <a href="${esc(brand.siteUrl)}" target="_blank" style="color:${C.pinkDeep};">${esc(brand.siteUrl.replace(/^https?:\/\//, ""))}</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function heading(orderNumber: string, title: string) {
  return `<p style="margin:0 0 4px;font-family:${FONT};font-size:14px;line-height:20px;font-weight:bold;color:${C.pinkDeep};text-align:center;">Pedido #${esc(orderNumber)}</p>
<h1 style="margin:0 0 14px;font-family:${FONT};font-size:26px;line-height:32px;font-weight:800;color:${C.ink};text-align:center;">${esc(title)}</h1>`;
}

function statusPill(label: string, paid: boolean) {
  const bg = paid ? C.mint : C.sand;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 18px;">
  <tr><td bgcolor="${bg}" style="background-color:${bg};border-radius:999px;padding:8px 18px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:bold;color:${C.ink};">${esc(label)}</td></tr>
</table>`;
}

/** Sem sistema de rastreio: a promessa é avisar quando o pedido sair, não enviar um link. */
const SHIPPING_NOTICE = `Assim que o seu pedido for enviado, avisaremos você por e-mail. A entrega acontece ${DELIVERY_WINDOW_TEXT}.`;

const DELIVERY_CODE_NOTE = "Guarde este código: ele identifica a entrega do seu pedido pela nossa transportadora.";

function deliveryCodeBlock(order: EmailOrder) {
  if (!order.deliveryCode) return "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0;">
  <tr><td align="center" style="border:2px dashed ${C.pinkSoft};border-radius:18px;padding:16px;">
    <p style="margin:0 0 4px;font-family:${FONT};font-size:13px;line-height:18px;color:${C.inkSoft};">Código de entrega</p>
    <p style="margin:0 0 6px;font-family:${FONT};font-size:22px;line-height:28px;font-weight:800;letter-spacing:1px;color:${C.ink};">${esc(order.deliveryCode)}</p>
    <p style="margin:0;font-family:${FONT};font-size:13px;line-height:19px;color:${C.inkSoft};">${DELIVERY_CODE_NOTE}</p>
  </td></tr>
</table>`;
}

function deliveryCodeText(order: EmailOrder) {
  return order.deliveryCode ? [`Código de entrega: ${order.deliveryCode}`, DELIVERY_CODE_NOTE, ""] : [];
}

// ----------------------------------------------------------------------------
// 1. Confirmação do pedido
// ----------------------------------------------------------------------------

export function buildOrderConfirmationEmail(order: EmailOrder, brand: EmailBrand): RenderedEmail {
  const pay = paymentState(order.status);
  const name = firstName(order.customerName);
  const ready = isTrackingReady(order);
  const url = orderUrl(order, brand);
  const subject = `Recebemos seu pedido #${order.number} | ${brand.storeName}`;
  const awaiting = !pay.paid && (order.status === "AWAITING_PAYMENT" || order.status === "PENDING");

  const intro = pay.paid
    ? "Seu pagamento foi confirmado e já estamos separando seus produtos."
    : awaiting
      ? "Recebemos seu pedido. Assim que o pagamento for confirmado, começamos a separar seus produtos."
      : "Recebemos seu pedido. Veja abaixo o resumo.";

  const itemRows = order.items
    .map(
      (i) => `<tr>
  <td style="padding:10px 0;border-bottom:1px solid ${C.pinkSoft};font-family:${FONT};font-size:15px;line-height:21px;color:${C.ink};">
    <strong>${esc(i.name)}</strong><br>
    <span style="font-size:13px;color:${C.inkSoft};">${i.volume ? `${esc(i.volume)} · ` : ""}${i.quantity} × ${brl(i.priceCents)}</span>
  </td>
  <td align="right" valign="top" style="padding:10px 0;border-bottom:1px solid ${C.pinkSoft};font-family:${FONT};font-size:15px;line-height:21px;font-weight:bold;color:${C.ink};white-space:nowrap;">${brl(i.priceCents * i.quantity)}</td>
</tr>`,
    )
    .join("\n");

  const line = (label: string, value: string) => `<tr>
  <td style="padding:4px 0;font-family:${FONT};font-size:14px;line-height:20px;color:${C.inkSoft};">${label}</td>
  <td align="right" style="padding:4px 0;font-family:${FONT};font-size:14px;line-height:20px;color:${C.ink};white-space:nowrap;">${value}</td>
</tr>`;

  const totals = [
    line("Subtotal", brl(order.subtotalCents)),
    line("Frete", order.shippingCents === 0 ? "Grátis" : brl(order.shippingCents)),
    order.discountCents > 0 ? line("Descontos", `- ${brl(order.discountCents)}`) : "",
    `<tr>
  <td style="padding:10px 0 0;font-family:${FONT};font-size:17px;line-height:24px;font-weight:bold;color:${C.ink};">${pay.totalLabel}</td>
  <td align="right" style="padding:10px 0 0;font-family:${FONT};font-size:22px;line-height:28px;font-weight:800;color:${C.ink};white-space:nowrap;">${brl(order.totalCents)}</td>
</tr>`,
  ]
    .filter(Boolean)
    .join("\n");

  const trackingBlock = ready
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0;">
  <tr><td bgcolor="${C.blush}" style="background-color:${C.blush};border-radius:18px;padding:20px 16px;">
    <p style="margin:0;font-family:${FONT};font-size:15px;line-height:22px;color:${C.ink};text-align:center;">${order.trackingUrl ? "Seu pedido já pode ser acompanhado." : `Seu pedido já foi enviado. A entrega acontece ${DELIVERY_WINDOW_TEXT}.`}</p>
    ${order.trackingUrl ? `<div style="margin:14px 0 0;">${button("Rastrear meu pedido", order.trackingUrl)}</div>` : ""}
    ${trackingDetails(order)}
  </td></tr>
</table>`
    : `<p style="margin:22px 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.inkSoft};text-align:center;">${SHIPPING_NOTICE}</p>`;

  const payButton = awaiting
    ? `<div style="margin:0 0 20px;">${button("Ver pedido e pagar com Pix", url, C.ink)}</div>`
    : "";

  const body = `${heading(order.number, `Oi, ${name}! Recebemos seu pedido`)}
${statusPill(pay.label, pay.paid)}
<p style="margin:0 0 20px;font-family:${FONT};font-size:15px;line-height:23px;color:${C.inkSoft};text-align:center;">${intro}</p>
${payButton}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${itemRows}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0;">
${totals}
</table>
${deliveryCodeBlock(order)}
${trackingBlock}
<p style="margin:22px 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.inkSoft};text-align:center;">Acompanhe o pedido a qualquer momento: <a href="${esc(url)}" target="_blank" style="color:${C.pinkDeep};">abrir página do pedido</a></p>`;

  const text = [
    `Oi, ${name}! Recebemos seu pedido #${order.number}.`,
    "",
    `Status: ${pay.label}`,
    intro,
    "",
    "Itens:",
    ...order.items.map(
      (i) => `- ${i.name}${i.volume ? ` (${i.volume})` : ""}: ${i.quantity} x ${brl(i.priceCents)} = ${brl(i.priceCents * i.quantity)}`,
    ),
    "",
    `Subtotal: ${brl(order.subtotalCents)}`,
    `Frete: ${order.shippingCents === 0 ? "Grátis" : brl(order.shippingCents)}`,
    ...(order.discountCents > 0 ? [`Descontos: - ${brl(order.discountCents)}`] : []),
    `${pay.totalLabel}: ${brl(order.totalCents)}`,
    "",
    ...deliveryCodeText(order),
    ...(ready
      ? [
          order.trackingUrl ? `Rastrear meu pedido: ${order.trackingUrl}` : `Seu pedido já foi enviado. A entrega acontece ${DELIVERY_WINDOW_TEXT}.`,
          ...(order.trackingCarrier ? [`Transportadora: ${order.trackingCarrier}`] : []),
          ...(order.trackingCode ? [`Código de rastreio: ${order.trackingCode}`] : []),
        ]
      : [SHIPPING_NOTICE]),
    "",
    `Página do pedido${awaiting ? " (pagamento com Pix)" : ""}: ${url}`,
    "",
    brand.storeName,
  ].join("\n");

  return {
    subject,
    html: layout({ brand, title: subject, preheader: `${pay.label} · ${pay.totalLabel}: ${brl(order.totalCents)}`, body }),
    text,
  };
}

// ----------------------------------------------------------------------------
// 2. Rastreio disponível
// ----------------------------------------------------------------------------

export function buildTrackingAvailableEmail(order: EmailOrder, brand: EmailBrand): RenderedEmail {
  const name = firstName(order.customerName);
  const hasLink = Boolean(order.trackingUrl);
  // Com link: "Rastreio disponível". Sem link (transportadora própria, sem rastreio online): aviso de envio.
  const subject = hasLink
    ? `Rastreio disponível para o pedido #${order.number}`
    : `Seu pedido #${order.number} foi enviado`;
  const url = orderUrl(order, brand);
  const intro = hasLink
    ? "Seu pedido foi enviado e já pode ser acompanhado pelo link abaixo."
    : `Seu pedido saiu para entrega com a nossa transportadora. A entrega acontece ${DELIVERY_WINDOW_TEXT}.`;
  const closing = hasLink
    ? "As atualizações da transportadora podem levar algumas horas para aparecer."
    : "Tenha o código de entrega em mãos ao receber o pedido ou se precisar falar com a gente.";

  const body = `${heading(order.number, "Seu pedido está a caminho")}
<p style="margin:0 0 22px;font-family:${FONT};font-size:15px;line-height:23px;color:${C.inkSoft};text-align:center;">Oi, ${esc(name)}! ${intro}</p>
${hasLink ? button("Rastrear meu pedido", order.trackingUrl!) : ""}
${trackingDetails(order)}
${deliveryCodeBlock(order)}
<p style="margin:22px 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.inkSoft};text-align:center;">${closing}<br>Resumo da compra: <a href="${esc(url)}" target="_blank" style="color:${C.pinkDeep};">abrir página do pedido</a></p>`;

  const text = [
    `Oi, ${name}! ${hasLink ? `Seu pedido #${order.number} foi enviado.` : `Seu pedido #${order.number} saiu para entrega com a nossa transportadora.`}`,
    ...(hasLink ? [] : [`A entrega acontece ${DELIVERY_WINDOW_TEXT}.`]),
    "",
    ...(hasLink ? [`Rastrear meu pedido: ${order.trackingUrl}`] : []),
    ...(order.trackingCarrier ? [`Transportadora: ${order.trackingCarrier}`] : []),
    ...(order.trackingCode ? [`Código de rastreio: ${order.trackingCode}`] : []),
    ...(hasLink || order.trackingCarrier || order.trackingCode ? [""] : []),
    ...deliveryCodeText(order),
    closing,
    `Resumo da compra: ${url}`,
    "",
    brand.storeName,
  ].join("\n");

  return {
    subject,
    html: layout({ brand, title: subject, preheader: hasLink ? "Seu pedido foi enviado. Acompanhe a entrega." : "Seu pedido saiu para entrega.", body }),
    text,
  };
}

export function renderEmail(type: EmailType, order: EmailOrder, brand: EmailBrand): RenderedEmail {
  return type === "tracking_available"
    ? buildTrackingAvailableEmail(order, brand)
    : buildOrderConfirmationEmail(order, brand);
}

/**
 * Código de rastreio FICTÍCIO no formato dos Correios (2 letras + 9 dígitos + BR), sorteado a cada chamada.
 * Só para prévias e envio de teste: o código de um pedido real é sempre o que a transportadora forneceu.
 */
export function randomSampleTrackingCode() {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join("");
  return `AP${digits}BR`;
}

/** Pedido fictício usado nas prévias e no envio de teste do painel. */
export function sampleEmailOrder(over: Partial<EmailOrder> = {}): EmailOrder {
  return {
    id: "pedido-exemplo",
    number: "PG-EXEMPLO",
    accessToken: "token-exemplo",
    status: "AWAITING_PAYMENT",
    customerName: "Mariana Souza",
    customerEmail: "mariana@exemplo.com",
    subtotalCents: 16980,
    shippingCents: 1990,
    discountCents: 0,
    totalCents: 18970,
    deliveryCode: `PG-ENT-${Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join("")}`,
    items: [
      { name: "Body Splash Pink Glow", volume: "200ml", quantity: 2, priceCents: 4990 },
      { name: "Perfume Rosé Intense", volume: "100ml", quantity: 1, priceCents: 7000 },
    ],
    trackingUrl: null,
    trackingCarrier: null,
    trackingCode: null,
    trackingDispatched: false,
    ...over,
  };
}
