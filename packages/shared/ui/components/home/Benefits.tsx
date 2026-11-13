import { Truck, CreditCard, RefreshCw, ShieldCheck } from "lucide-react";

const ITEMS = [
  { icon: Truck, title: "Frete grátis acima de R$ 199", text: "Para todo o Brasil, com rastreio." },
  { icon: CreditCard, title: "6x sem juros", text: "Cartão, Pix com desconto ou boleto." },
  { icon: RefreshCw, title: "Troca fácil", text: "7 dias para trocar sem perguntas." },
  { icon: ShieldCheck, title: "Pagamento seguro", text: "Checkout criptografado pela Dotfy." },
];

export function Benefits() {
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6">
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {ITEMS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3 items-start bg-white rounded-3xl p-4">
            <span className="size-10 shrink-0 rounded-full bg-blush text-pink-deep grid place-items-center">
              <Icon className="size-5" />
            </span>
            <div>
              <p className="font-bold text-sm leading-tight">{title}</p>
              <p className="text-xs text-ink-soft mt-0.5">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
