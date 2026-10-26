export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display font-extrabold text-2xl sm:text-3xl tracking-tight leading-none ${className}`}>
      <span className="text-ink">pink</span>
      <span className="relative inline-block text-pink">
        go
        <span
          aria-hidden
          className="absolute -right-2.5 -top-1 size-2.5 rounded-full bg-gold"
        />
      </span>
    </span>
  );
}
