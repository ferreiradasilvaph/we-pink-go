import { Check, PackageCheck } from "lucide-react";
import { DELIVERY_WINDOW_TEXT } from "@/lib/email/tracking";

type Props = {
  deliveryCode: string | null;
  createdAt: Date;
  /** Data da confirmação pelo gateway; null enquanto o pagamento não foi confirmado. */
  paidAt: Date | null;
  /** Data em que a loja marcou o pedido como enviado; null enquanto não saiu. */
  dispatchedAt: Date | null;
  city: string;
  state: string;
  trackingUrl: string | null;
  trackingCarrier: string | null;
  trackingCode: string | null;
};

const date = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/**
 * "Acompanhe sua entrega" da página do pedido. A loja entrega por transportadora própria, sem rastreio
 * online, então a área mostra só o que a loja realmente sabe: pedido recebido, pagamento confirmado pelo
 * gateway e envio marcado no painel, mais o código de entrega e o prazo informado em /ajuda.
 */
export function DeliveryTracker(p: Props) {
  const paid = Boolean(p.paidAt);
  const sent = Boolean(p.dispatchedAt);
  const steps = [
    { title: "Pedido recebido", done: true, detail: date(p.createdAt) },
    {
      title: "Pagamento confirmado",
      done: paid,
      detail: paid ? date(p.paidAt!) : "Aguardando a confirmação do pagamento",
    },
    {
      title: "Pedido enviado",
      done: sent,
      detail: sent
        ? `${date(p.dispatchedAt!)} · saiu com a nossa transportadora`
        : paid
          ? "Estamos separando seus produtos. Pedidos pagos até as 14h saem no mesmo dia útil."
          : "Sai depois que o pagamento for confirmado",
    },
    {
      title: `Entrega em ${p.city}/${p.state}`,
      done: false,
      detail: sent ? `Prevista ${DELIVERY_WINDOW_TEXT}` : `Prazo ${DELIVERY_WINDOW_TEXT}`,
    },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <section className="bg-white rounded-blob p-6 sm:p-8" aria-labelledby="entrega-titulo">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="entrega-titulo" className="font-display font-bold text-2xl flex items-center gap-2">
            <PackageCheck className="size-6 text-pink" /> Acompanhe sua entrega
          </h2>
          <p className="text-sm text-ink-soft mt-1">Entrega feita pela nossa transportadora. Avisamos por e-mail quando o pedido for enviado.</p>
        </div>
        {p.deliveryCode && (
          <div className="rounded-2xl border-2 border-dashed border-pink-soft px-4 py-2 text-center">
            <p className="text-xs text-ink-soft">Código de entrega</p>
            <p className="font-mono font-bold text-lg tracking-wide">{p.deliveryCode}</p>
          </div>
        )}
      </div>

      <ol className="mt-6 grid gap-4 sm:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} aria-current={i === current ? "step" : undefined} className="flex sm:flex-col gap-3">
            <span
              className={`shrink-0 size-8 rounded-full grid place-items-center text-sm font-bold ${
                s.done ? "bg-pink text-white" : i === current ? "border-2 border-pink text-pink-deep" : "border-2 border-pink-soft text-ink-soft"
              }`}
            >
              {s.done ? <Check className="size-4" /> : i + 1}
            </span>
            <div>
              <p className={`font-semibold leading-tight ${s.done || i === current ? "" : "text-ink-soft"}`}>{s.title}</p>
              <p className="text-xs text-ink-soft mt-0.5">{s.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      {p.deliveryCode && (
        <p className="mt-5 text-sm text-ink-soft">
          Guarde o código de entrega: ele identifica o seu pedido com a nossa transportadora.
        </p>
      )}

      {p.trackingUrl && (
        <p className="mt-4">
          <a href={p.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 px-6 items-center rounded-full bg-ink text-white font-bold hover:bg-pink-deep">
            Rastrear meu pedido
          </a>
          {(p.trackingCarrier || p.trackingCode) && (
            <span className="block mt-2 text-sm text-ink-soft">{[p.trackingCarrier, p.trackingCode].filter(Boolean).join(" · ")}</span>
          )}
        </p>
      )}
    </section>
  );
}
