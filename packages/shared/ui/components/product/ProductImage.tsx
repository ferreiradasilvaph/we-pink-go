"use client";

import Image from "next/image";
import { useState } from "react";
import { absoluteImage } from "../../lib/images";

/**
 * Imagem do produto com fallback elegante. As fotos reais vão em /public/images/<slug>.jpg;
 * enquanto não existirem, mostramos um "frasco" ilustrado com as iniciais do produto.
 */
export function ProductImage({
  src,
  alt,
  name,
  className = "",
  sizes = "(min-width: 1024px) 25vw, 50vw",
  priority = false,
}: {
  src: string;
  alt: string;
  name: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const hue = hueFromString(name);

  return (
    <div className={`relative overflow-hidden bg-blush ${className}`}>
      {!failed ? (
        <Image
          src={absoluteImage(src)}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="absolute inset-0 grid place-items-center dots"
          style={{ background: `linear-gradient(160deg, hsl(${hue} 100% 96%), hsl(${hue} 90% 88%))` }}
          aria-hidden
        >
          <Bottle hue={hue} label={initials(name)} />
        </div>
      )}
    </div>
  );
}

function Bottle({ hue, label }: { hue: number; label: string }) {
  return (
    <svg viewBox="0 0 120 160" className="w-[45%] max-w-[120px] drop-shadow-lg">
      <rect x="46" y="6" width="28" height="22" rx="4" fill={`hsl(${hue} 60% 30%)`} />
      <rect x="40" y="26" width="40" height="10" rx="3" fill={`hsl(${hue} 50% 45%)`} />
      <path
        d="M30 44c0-6 5-10 10-10h40c5 0 10 4 10 10v96c0 8-6 14-14 14H44c-8 0-14-6-14-14V44z"
        fill={`hsl(${hue} 95% 70%)`}
      />
      <path d="M38 48h10v88h-10z" fill="white" opacity=".35" />
      <rect x="34" y="78" width="52" height="40" rx="6" fill="white" opacity=".9" />
      <text
        x="60"
        y="104"
        textAnchor="middle"
        fontFamily="var(--font-bricolage), sans-serif"
        fontWeight="800"
        fontSize="22"
        fill={`hsl(${hue} 80% 40%)`}
      >
        {label}
      </text>
    </svg>
  );
}

function initials(name: string) {
  const words = name
    .replace(/desodorante|colônia|colonia|body|splash|cream|butter|shower|dream|kit|ritual|my|hair|the/gi, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const pick = (words.length ? words : name.split(/\s+/)).slice(0, 2);
  return pick.map((w) => w[0]?.toUpperCase() ?? "").join("");
}

function hueFromString(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  // Mantém no espectro rosa/roxo/laranja para combinar com a marca
  const palette = [330, 340, 320, 350, 300, 15, 45, 280];
  return palette[h % palette.length];
}
