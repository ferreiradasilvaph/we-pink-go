/**
 * Retrato ilustrado, gerado por código, para cada pessoa dos depoimentos.
 *
 * Não é foto: é um busto estilizado (flat, na paleta da marca) cujos traços — tom de
 * pele, penteado, cor do cabelo, brinco, óculos, fundo — são escolhidos de forma
 * determinística a partir do nome. O mesmo nome gera sempre o mesmo rosto; nomes
 * diferentes geram rostos diferentes.
 */

type Look = {
  bg: string;
  skin: string;
  hair: string;
  style: "wavy" | "bob" | "curly" | "bun" | "short" | "braids";
  earring: boolean;
  glasses: boolean;
  blush: string;
};

const BG = ["#ff1f8e", "#d8006f", "#f2c94c", "#c8f5e4", "#ffd3e6", "#9b5de5", "#fff0d8", "#1f0a16"];
const SKIN = ["#f6d5b8", "#e8b894", "#c98e63", "#a9714d", "#8a5536", "#5c3a28"];
const HAIR = ["#2b1b17", "#4a2c1c", "#8b4a21", "#c17c3e", "#1f0a16", "#e3c3a6", "#6b2d5c", "#d8006f"];
const STYLES: Look["style"][] = ["wavy", "bob", "curly", "bun", "short", "braids"];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function lookFor(name: string): Look {
  const h = hash(name);
  const pick = <T,>(arr: T[], shift: number) => arr[(h >>> shift) % arr.length];
  const bg = pick(BG, 0);
  return {
    bg,
    skin: pick(SKIN, 4),
    hair: pick(HAIR, 8),
    style: pick(STYLES, 12),
    earring: ((h >>> 16) & 3) !== 0, // 3 em 4 usam brinco
    glasses: ((h >>> 18) & 3) === 0, // 1 em 4 usa óculos
    blush: bg === "#ff1f8e" || bg === "#d8006f" ? "#ffb3d4" : "#ff8fc2",
  };
}

/** Texto escuro sobre fundos claros, para o traço do cabelo/óculos não sumir. */
function onDark(bg: string) {
  return bg === "#1f0a16" || bg === "#9b5de5" || bg === "#d8006f";
}

export function TestimonialAvatar({ name, className = "" }: { name: string; className?: string }) {
  const l = lookFor(name);
  const line = onDark(l.bg) ? "rgba(255,255,255,0.35)" : "rgba(31,10,22,0.18)";

  return (
    <svg viewBox="0 0 96 96" role="img" aria-label={`Ilustração de ${name}`} className={className}>
      <defs>
        <clipPath id={`clip-${hash(name)}`}>
          <circle cx="48" cy="48" r="48" />
        </clipPath>
      </defs>
      <g clipPath={`url(#clip-${hash(name)})`}>
        {/* fundo */}
        <rect width="96" height="96" fill={l.bg} />
        {/* ombros / blusa */}
        <path d="M14 96c0-18 14-28 34-28s34 10 34 28z" fill="#ffffff" opacity="0.92" />
        {/* cabelo atrás da cabeça (volumes longos) */}
        {l.style === "wavy" && (
          <path d="M24 44c0-16 10-26 24-26s24 10 24 26v30c-4-4-8 2-12-2-4 4-8-2-12 2-4-4-8 2-12-2-4 4-8-2-12 2z" fill={l.hair} />
        )}
        {l.style === "braids" && (
          <>
            <path d="M26 44c0-16 10-26 22-26s22 10 22 26v34H26z" fill={l.hair} />
            <path d="M30 50v30M36 52v30M60 52v30M66 50v30" stroke={line} strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {l.style === "curly" && (
          <>
            <circle cx="30" cy="46" r="11" fill={l.hair} />
            <circle cx="66" cy="46" r="11" fill={l.hair} />
            <circle cx="36" cy="34" r="12" fill={l.hair} />
            <circle cx="60" cy="34" r="12" fill={l.hair} />
            <circle cx="48" cy="28" r="13" fill={l.hair} />
            <circle cx="28" cy="60" r="9" fill={l.hair} />
            <circle cx="68" cy="60" r="9" fill={l.hair} />
          </>
        )}
        {/* cabeça */}
        <ellipse cx="48" cy="48" rx="19" ry="22" fill={l.skin} />
        {/* orelhas */}
        <circle cx="29" cy="50" r="4" fill={l.skin} />
        <circle cx="67" cy="50" r="4" fill={l.skin} />
        {/* cabelo na frente / topo */}
        {l.style === "wavy" && <path d="M29 42c0-12 8-20 19-20s19 8 19 20c-6-6-11-9-19-9s-13 3-19 9z" fill={l.hair} />}
        {l.style === "bob" && (
          <path d="M27 48c0-16 8-26 21-26s21 10 21 26v12c0 3-2 5-5 5h-3V50c-5-4-9-6-13-6s-8 2-13 6v15h-3c-3 0-5-2-5-5z" fill={l.hair} />
        )}
        {l.style === "bun" && (
          <>
            <circle cx="48" cy="20" r="10" fill={l.hair} />
            <path d="M29 44c0-12 8-20 19-20s19 8 19 20c-6-6-11-8-19-8s-13 2-19 8z" fill={l.hair} />
          </>
        )}
        {l.style === "short" && <path d="M29 42c0-11 8-18 19-18s19 7 19 18c-5-4-11-6-19-6s-14 2-19 6z" fill={l.hair} />}
        {l.style === "braids" && <path d="M29 42c0-12 8-20 19-20s19 8 19 20c-6-5-11-7-19-7s-13 2-19 7z" fill={l.hair} />}
        {l.style === "curly" && <path d="M30 44c0-11 8-18 18-18s18 7 18 18c-5-4-10-6-18-6s-13 2-18 6z" fill={l.hair} />}
        {/* bochechas */}
        <circle cx="37" cy="55" r="4" fill={l.blush} opacity="0.8" />
        <circle cx="59" cy="55" r="4" fill={l.blush} opacity="0.8" />
        {/* olhos */}
        <circle cx="41" cy="48" r="2.2" fill="#1f0a16" />
        <circle cx="55" cy="48" r="2.2" fill="#1f0a16" />
        {/* sorriso */}
        <path d="M42 58c3 3 9 3 12 0" stroke="#1f0a16" strokeWidth="2" strokeLinecap="round" fill="none" />
        {/* óculos */}
        {l.glasses && (
          <g stroke="#1f0a16" strokeWidth="1.8" fill="none">
            <circle cx="41" cy="48" r="6" />
            <circle cx="55" cy="48" r="6" />
            <path d="M47 48h2" />
          </g>
        )}
        {/* brincos */}
        {l.earring && (
          <>
            <circle cx="29" cy="56" r="2.2" fill="#f2c94c" />
            <circle cx="67" cy="56" r="2.2" fill="#f2c94c" />
          </>
        )}
      </g>
    </svg>
  );
}
