import { AppLink as Link } from "../AppLink";

export function SectionHeading({
  title,
  subtitle,
  href,
  linkLabel = "Ver tudo",
}: {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-4 mb-6">
      <div>
        <h2 className="font-display font-extrabold text-3xl sm:text-4xl leading-none">{title}</h2>
        {subtitle && <p className="text-ink-soft mt-2">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className="shrink-0 font-bold text-pink-deep underline-offset-4 hover:underline">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}
