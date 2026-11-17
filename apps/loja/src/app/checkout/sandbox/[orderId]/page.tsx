import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { QrCode, CreditCard, Barcode } from "lucide-react";
import { getOrderForCustomer } from "@/lib/orders";
import { getDotfyMode } from "@/lib/dotfy";
import { formatBRL, installmentCents } from "@pinkgo/shared/ui/lib/money";
import { simulateDotfyPaymentAction } from "@/app/actions/sandbox";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Checkout Dotfy (sandbox)" };

export default async function SandboxCheckoutPage(props: PageProps<"/checkout/sandbox/[orderId]">) {
  if (getDotfyMode() !== "sandbox") notFound();
  const [{ orderId }, sp] = await Promise.all([props.params, props.searchParams]);
  const token = Array.isArray(sp.t) ? sp.t[0] : sp.t;
  const order = await getOrderForCustomer(orderId, token);
  if (!order) notFound();
  if (order.status === "PAID") redirect(`/pedido/${order.id}?t=${order.accessToken}`);

  return (
    <div className="min-h-[70vh] bg-ink text-white">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
        <div className="flex items-center justify-between mb-8">
          <p className="font-display font-extrabold text-2xl">
            dotfy<span className="text-pink">.</span>checkout
          </p>
          <span className="rounded-full bg-gold text-ink text-xs font-bold px-3 py-1">Sandbox</span>
        </div>

        <div className="rounded-[2rem] bg-white text-ink p-6 sm:p-10 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-ink-soft">Pedido {order.number}</p>
              <p className="font-display font-extrabold text-4xl">{formatBRL(order.totalCents)}</p>
              <p className="text-sm text-ink-soft mt-1">
                {order.customerName} · {order.customerEmail}
              </p>
            </div>
            <ul className="text-sm text-ink-soft">
              {order.items.map((i) => (
                <li key={i.id}>
                  {i.quantity}× {i.name}
                </li>
              ))}
            </ul>
          </div>

          <p className="rounded-2xl bg-blush text-sm p-4 leading-relaxed">
            Esta tela substitui o checkout real da Dotfy enquanto a conta não existe. Cada botão abaixo
            envia ao seu webhook exatamente o evento que a Dotfy enviaria, assinado com o segredo do .env.
          </p>

          <div className="grid sm:grid-cols-3 gap-4">
            <SimButton orderId={order.id} token={order.accessToken} method="pix" outcome="paid" icon={<QrCode className="size-6" />} title="Pagar com Pix" subtitle="Aprovação imediata" />
            <SimButton
              orderId={order.id}
              token={order.accessToken}
              method="credit_card"
              outcome="paid"
              installments={6}
              icon={<CreditCard className="size-6" />}
              title="Cartão em 6x"
              subtitle={`6× ${formatBRL(installmentCents(order.totalCents))}`}
            />
            <SimButton orderId={order.id} token={order.accessToken} method="boleto" outcome="pending" icon={<Barcode className="size-6" />} title="Boleto" subtitle="Fica aguardando" />
          </div>

          <div className="flex flex-wrap gap-3 border-t border-pink-soft pt-6">
            <form action={simulateDotfyPaymentAction}>
              <input type="hidden" name="orderId" value={order.id} />
              <input type="hidden" name="token" value={order.accessToken} />
              <input type="hidden" name="method" value="credit_card" />
              <input type="hidden" name="outcome" value="refused" />
              <button className="h-11 px-5 rounded-full border-2 border-ink font-bold text-sm hover:bg-blush">
                Simular cartão recusado
              </button>
            </form>
            <a href={`/pedido/${order.id}?t=${order.accessToken}&status=cancel`} className="h-11 px-5 inline-flex items-center rounded-full text-sm font-bold text-ink-soft hover:bg-blush">
              Desistir e voltar à loja
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function SimButton({
  orderId,
  token,
  method,
  outcome,
  installments = 1,
  icon,
  title,
  subtitle,
}: {
  orderId: string;
  token: string;
  method: string;
  outcome: string;
  installments?: number;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <form action={simulateDotfyPaymentAction}>
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="method" value={method} />
      <input type="hidden" name="outcome" value={outcome} />
      <input type="hidden" name="installments" value={installments} />
      <button className="w-full rounded-3xl border-2 border-pink-soft p-5 text-left hover:border-pink hover:bg-rosewater transition">
        <span className="size-11 rounded-full bg-pink text-white grid place-items-center mb-3">{icon}</span>
        <span className="block font-bold">{title}</span>
        <span className="block text-sm text-ink-soft">{subtitle}</span>
      </button>
    </form>
  );
}
