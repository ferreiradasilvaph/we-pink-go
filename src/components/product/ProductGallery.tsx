"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";

/**
 * Galeria da página do produto: foto grande + miniaturas clicáveis.
 * `children` é renderizado sobre a foto principal (selo de desconto, por exemplo).
 */
export function ProductGallery({
  images,
  name,
  children,
}: {
  images: string[];
  name: string;
  children?: ReactNode;
}) {
  const [active, setActive] = useState(0);
  const main = images[active] ?? images[0];

  return (
    <div className="lg:sticky lg:top-28 space-y-3">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[3rem] bg-white shadow-card">
        <Image
          key={main}
          src={main}
          alt={`${name}, foto ${active + 1} de ${images.length}`}
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover"
        />
        {children}
        {images.length > 1 && (
          <span className="absolute bottom-4 right-4 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-ink backdrop-blur">
            {active + 1}/{images.length}
          </span>
        )}
      </div>

      {images.length > 1 && (
        <div
          className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 py-1"
          role="tablist"
          aria-label="Fotos do produto"
        >
          {images.map((src, i) => {
            const selected = i === active;
            return (
              <button
                key={src}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`Foto ${i + 1}`}
                onClick={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                className={`relative aspect-[4/5] w-16 sm:w-20 shrink-0 overflow-hidden rounded-2xl bg-white ring-2 ring-offset-2 ring-offset-rosewater transition ${
                  selected ? "ring-pink" : "ring-transparent hover:ring-blush"
                }`}
              >
                <Image src={src} alt="" fill sizes="80px" className="object-cover" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
