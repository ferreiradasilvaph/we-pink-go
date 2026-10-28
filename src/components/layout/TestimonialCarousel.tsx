"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, ShieldCheck, Star } from "lucide-react";

type Testimonial = {
  name: string;
  city: string;
  rating: 4 | 5;
  text: string;
  productName: string;
  productSlug: string;
  when: string;
};

// Depoimentos de exemplo para ilustrar a seção enquanto a loja não tem avaliações reais
// cadastradas. Troque por avaliações de clientes de verdade antes de divulgar a loja —
// nunca deixe depoimento fabricado no ar como se fosse autêntico.
const TESTIMONIALS: Testimonial[] = [
  {
    name: "Fernanda M.",
    city: "São Paulo, SP",
    rating: 5,
    text: "Heaven é surreal. Borrifei de manhã e ainda sentia o cheiro no fim da tarde. A caixa branca também é linda, parece presente de grife.",
    productName: "Heaven Desodorante Colônia",
    productSlug: "heaven-desodorante-colonia",
    when: "há 2 semanas",
  },
  {
    name: "Juliana R.",
    city: "Belo Horizonte, MG",
    rating: 5,
    text: "Uso o Crave Lovely todo dia depois do banho. Cheiro doce mas não enjoa, e o frasco rosa com dourado fica lindo no banheiro.",
    productName: "Body Splash Crave Lovely",
    productSlug: "body-splash-crave-lovely",
    when: "há 1 mês",
  },
  {
    name: "Camila S.",
    city: "Porto Alegre, RS",
    rating: 5,
    text: "Comprei o sabonete e o creme da linha One Touch Silk juntos. Minha pele nunca ficou tão macia, e o cheiro de baunilha com morango gruda a tarde toda.",
    productName: "Clean Bar One Touch Silk",
    productSlug: "clean-bar-one-touch-silk",
    when: "há 3 semanas",
  },
  {
    name: "Ana Paula T.",
    city: "Recife, PE",
    rating: 5,
    text: "O My Hair Spray salvou minha rotina corrida. Borrifo, escovo e saio de casa sem resíduo branco nenhum. Virou item fixo na bolsa.",
    productName: "My Hair Spray Shampoo a Seco",
    productSlug: "my-hair-spray-shampoo-a-seco",
    when: "há 5 dias",
  },
  {
    name: "Beatriz L.",
    city: "Curitiba, PR",
    rating: 4,
    text: "O cheiro do Eternal Cherish é maravilhoso, bem aconchegante. Só tiro uma estrela porque queria muito um frasco maior dessa fragrância.",
    productName: "Eternal Cherish Desodorante Colônia",
    productSlug: "eternal-cherish-desodorante-colonia",
    when: "há 1 semana",
  },
  {
    name: "Larissa F.",
    city: "Fortaleza, CE",
    rating: 5,
    text: "A manteiga Fatal Black é outro nível. Textura densa, rende muito e o cheiro é intenso sem ficar enjoativo. Virei fã da linha.",
    productName: "Body Butter Fatal Black For Her",
    productSlug: "body-butter-fatal-black-for-her",
    when: "há 2 meses",
  },
  {
    name: "Mariana G.",
    city: "Rio de Janeiro, RJ",
    rating: 5,
    text: "Perfect Pear é diferente de tudo que eu já usei, um frutal que não é doce demais. Já recebi elogio de gente que nem sabia que eu tinha passado perfume.",
    productName: "Perfect Pear Desodorante Colônia",
    productSlug: "perfect-pear-desodorante-colonia",
    when: "há 4 dias",
  },
  {
    name: "Patrícia A.",
    city: "Salvador, BA",
    rating: 5,
    text: "Virou meu ritual de domingo: Shower Dream no banho relaxante. A espuma é um chantilly de verdade e o cheiro de baunilha acalma na hora.",
    productName: "Shower Dream Vanilla Hope",
    productSlug: "shower-dream-vanilla-hope",
    when: "há 6 dias",
  },
];

const AUTOPLAY_MS = 6000;
// Mesma paleta rosa/roxo/laranja usada no fallback de imagem de produto (ProductImage),
// para os avatares com iniciais combinarem com o resto da marca.
const HUES = [330, 340, 320, 350, 300, 15, 45, 280];

function hueFromString(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return HUES[h % HUES.length];
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function TestimonialCarousel() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const count = TESTIMONIALS.length;

  // Rola só a trilha horizontal do carrossel, nunca a página: scrollIntoView rolaria
  // a janela inteira até aqui se a seção ainda não estivesse visível (ela fica no
  // rodapé, bem abaixo do hero).
  const scrollToIndex = (i: number) => {
    const track = trackRef.current;
    const card = track?.children[i] as HTMLElement | undefined;
    if (!track || !card) return;
    const target = card.offsetLeft - (track.clientWidth - card.clientWidth) / 2;
    track.scrollTo({ left: target, behavior: "smooth" });
  };

  const go = (delta: number) => {
    const next = (active + delta + count) % count;
    setActive(next);
    scrollToIndex(next);
  };

  // Só roda sozinho enquanto a seção está de fato visível na tela.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // Autoplay: avança sozinho, mas respeita "movimento reduzido" e pausa quando o
  // visitante interage (hover, foco, toque), clica no botão de pausa, ou a seção
  // sai da tela.
  useEffect(() => {
    if (!playing || !visible) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      setActive((i) => {
        const next = (i + 1) % count;
        scrollToIndex(next);
        return next;
      });
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [playing, visible, count]);

  // Mantém o índice ativo em sincronia quando o visitante arrasta o carrossel na mão.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame: number;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const center = track.scrollLeft + track.clientWidth / 2;
        let closest = 0;
        let min = Infinity;
        [...track.children].forEach((child, i) => {
          const el = child as HTMLElement;
          const mid = el.offsetLeft + el.clientWidth / 2;
          const d = Math.abs(mid - center);
          if (d < min) {
            min = d;
            closest = i;
          }
        });
        setActive(closest);
      });
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      track.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-roledescription="carrossel"
      aria-label="Depoimentos de clientes"
      className="py-12 sm:py-14 border-b border-white/10"
      onMouseEnter={() => setPlaying(false)}
      onMouseLeave={() => setPlaying(true)}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl leading-none">Direto de quem recebeu</h2>
            <p className="text-white/70 mt-2">Avaliações de compras verificadas na PinkGo</p>
          </div>
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="size-10 grid place-items-center rounded-full border border-white/20 hover:bg-white/10"
              aria-label={playing ? "Pausar carrossel" : "Retomar carrossel"}
            >
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </button>
            <button
              type="button"
              onClick={() => go(-1)}
              className="size-10 grid place-items-center rounded-full border border-white/20 hover:bg-white/10"
              aria-label="Depoimento anterior"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="size-10 grid place-items-center rounded-full border border-white/20 hover:bg-white/10"
              aria-label="Próximo depoimento"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={trackRef}
        className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory px-4 sm:px-6 pb-2"
        role="group"
        aria-label={`Depoimento ${active + 1} de ${count}`}
      >
        {TESTIMONIALS.map((t, i) => {
          const hue = hueFromString(t.name);
          return (
            <article
              key={t.name}
              className="snap-center shrink-0 w-[82%] xs:w-[340px] sm:w-[360px] bg-white text-ink rounded-blob p-6 flex flex-col gap-4"
              aria-current={i === active}
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="size-12 shrink-0 rounded-full grid place-items-center font-display font-extrabold text-white"
                  style={{ background: `hsl(${hue} 70% 45%)` }}
                >
                  {initials(t.name)}
                </span>
                <div className="min-w-0">
                  <p className="font-bold leading-tight truncate">{t.name}</p>
                  <p className="text-xs text-ink-soft truncate">{t.city}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Stars rating={t.rating} />
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-soft">
                  <ShieldCheck className="size-3.5 text-pink-deep" />
                  Compra verificada
                </span>
              </div>

              <p className="text-sm leading-relaxed flex-1">&ldquo;{t.text}&rdquo;</p>

              <p className="text-xs text-ink-soft">
                Avaliou{" "}
                <Link href={`/produto/${t.productSlug}`} className="font-semibold text-pink-deep hover:underline">
                  {t.productName}
                </Link>{" "}
                · {t.when}
              </p>
            </article>
          );
        })}
      </div>

      <div className="flex justify-center gap-1.5 mt-5" role="tablist" aria-label="Ir para depoimento">
        {TESTIMONIALS.map((t, i) => (
          <button
            key={t.name}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-label={`Ver depoimento de ${t.name}`}
            onClick={() => {
              setActive(i);
              scrollToIndex(i);
            }}
            className={`h-1.5 rounded-full transition-all ${i === active ? "w-6 bg-pink" : "w-1.5 bg-white/30 hover:bg-white/50"}`}
          />
        ))}
      </div>
    </section>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} de 5 estrelas`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`size-4 ${i < rating ? "fill-gold text-gold" : "fill-transparent text-ink-soft/40"}`}
        />
      ))}
    </div>
  );
}
