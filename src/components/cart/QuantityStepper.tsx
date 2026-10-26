"use client";

import { Minus, Plus } from "lucide-react";

export function QuantityStepper({
  value,
  onChange,
  size = "sm",
  label = "Quantidade",
}: {
  value: number;
  onChange: (next: number) => void;
  size?: "sm" | "md";
  label?: string;
}) {
  const h = size === "sm" ? "h-9" : "h-12";
  const btn = size === "sm" ? "size-9" : "size-12";

  return (
    <div
      className={`inline-flex items-center rounded-full border border-pink-soft bg-white ${h}`}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        className={`${btn} grid place-items-center rounded-full hover:bg-blush`}
        aria-label="Diminuir"
      >
        <Minus className="size-4" />
      </button>
      <span className="min-w-8 text-center font-bold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className={`${btn} grid place-items-center rounded-full hover:bg-blush`}
        aria-label="Aumentar"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
