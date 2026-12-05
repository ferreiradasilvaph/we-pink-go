import type { Metadata } from "next";

export const metadata: Metadata = { title: "Ajuda" };

const SECTIONS = [
  {
    id: "entrega",
    title: "Prazos de entrega",
    text: "Pedidos pagos até as 14h são postados no mesmo dia útil. O prazo varia de 2 a 10 dias úteis conforme a região. O código de entrega do seu pedido vai no e-mail de confirmação, e avisamos por e-mail assim que o pedido é enviado.",
  },
  {
    id: "trocas",
    title: "Trocas e devoluções",
    text: "Você tem 7 dias corridos após o recebimento para solicitar troca ou devolução de produtos lacrados. Basta responder ao e-mail de confirmação do pedido.",
  },
  {
    id: "pagamento",
    title: "Formas de pagamento",
    text: "Pix com aprovação imediata, cartão de crédito em até 6x sem juros e boleto bancário (compensação em até 2 dias úteis). O pagamento é processado pela Dotfy em ambiente criptografado.",
  },
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-10">
      <h1 className="font-display font-extrabold text-4xl sm:text-5xl">Ajuda</h1>
      {SECTIONS.map((s) => (
        <section key={s.id} id={s.id} className="bg-white rounded-blob p-6 sm:p-8 scroll-mt-28">
          <h2 className="font-display font-bold text-2xl mb-2">{s.title}</h2>
          <p className="text-ink-soft leading-relaxed">{s.text}</p>
        </section>
      ))}
    </div>
  );
}
