const PROMOS = [
  "Até 75% off em toda a loja",
  "6x sem juros no cartão",
  "Frete grátis acima de R$ 199",
  "Pix com confirmação na hora",
  "Troca fácil em até 7 dias",
];

export function PromoMarquee() {
  const line = [...PROMOS, ...PROMOS];
  return (
    <div className="bg-ink text-white text-[13px] font-semibold overflow-hidden" aria-label="Promoções">
      <div className="marquee py-2">
        {line.map((p, i) => (
          <span key={i} className="flex items-center gap-6 px-6 whitespace-nowrap">
            {p}
            <span className="inline-block size-1.5 rounded-full bg-pink" aria-hidden />
          </span>
        ))}
      </div>
    </div>
  );
}
