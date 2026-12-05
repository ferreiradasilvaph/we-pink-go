import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Truck, ShieldCheck, RefreshCw } from "lucide-react";
import { getAllActiveProducts, getProductBySlug, getRelatedProducts } from "@pinkgo/shared/catalog";
import Link from "next/link";
import { ProductGallery } from "@pinkgo/shared/ui/components/product/ProductGallery";
import { DiscountSticker } from "@pinkgo/shared/ui/components/product/PriceTag";
import { SectionHeading } from "@pinkgo/shared/ui/components/product/SectionHeading";
import { formatBRL, FREE_SHIPPING_THRESHOLD_CENTS } from "@pinkgo/shared/ui/lib/money";
import { parseGallery } from "@pinkgo/shared/ui/lib/types";
import { LiveProductGrid } from "@/components/availability/LiveProductGrid";
import { LiveProductPurchase } from "@/components/availability/LiveProductPurchase";
import { TrackViewContent } from "@/components/tracking/MetaPixel";

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllActiveProducts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(props: PageProps<"/produto/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const product = getProductBySlug(slug);
  if (!product) return { title: "Produto" };
  return {
    title: product.name,
    description: `${product.tagline}. ${product.description.slice(0, 150)}`,
    openGraph: { images: [product.image] },
  };
}

export default async function ProductPage(props: PageProps<"/produto/[slug]">) {
  const { slug } = await props.params;
  const product = getProductBySlug(slug);
  if (!product) notFound();
  const related = getRelatedProducts(product, 4);
  const gallery = parseGallery(product.gallery, product.image);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-12">
      <TrackViewContent
        id={product.id}
        name={product.name}
        category={product.category.name}
        priceCents={product.priceCents}
      />
      <nav className="text-sm text-ink-soft mb-6" aria-label="Você está em">
        <Link href="/" className="hover:text-pink-deep">Início</Link>
        <span className="mx-2">/</span>
        <Link href={`/categoria/${product.category.slug}`} className="hover:text-pink-deep">
          {product.category.name}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <ProductGallery images={gallery} name={product.name}>
          <DiscountSticker
            priceCents={product.priceCents}
            compareAtPriceCents={product.compareAtPriceCents}
            className="absolute left-4 top-4 scale-125 origin-top-left"
          />
        </ProductGallery>

        <div className="space-y-7">
          <div>
            {product.badge && (
              <span className="inline-block rounded-full bg-blush text-pink-deep px-3 py-1 text-xs font-bold mb-3">
                {product.badge}
              </span>
            )}
            <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.02]">{product.name}</h1>
            <p className="mt-3 text-lg text-pink-deep font-semibold">{product.tagline}</p>
            <p className="mt-1 text-sm text-ink-soft">{product.volume}</p>
          </div>

          <LiveProductPurchase product={product} />

          <ul className="grid sm:grid-cols-3 gap-2 text-xs">
            <li className="flex items-center gap-2 bg-white rounded-2xl p-3">
              <Truck className="size-4 text-pink shrink-0" />
              Frete grátis acima de {formatBRL(FREE_SHIPPING_THRESHOLD_CENTS)}
            </li>
            <li className="flex items-center gap-2 bg-white rounded-2xl p-3">
              <ShieldCheck className="size-4 text-pink shrink-0" />
              Pagamento seguro via Dotfy
            </li>
            <li className="flex items-center gap-2 bg-white rounded-2xl p-3">
              <RefreshCw className="size-4 text-pink shrink-0" />
              Troca em até 7 dias
            </li>
          </ul>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-2xl">Sobre</h2>
            <p className="text-ink-soft leading-relaxed">{product.description}</p>
          </section>

          {product.notes && (
            <section className="space-y-3">
              <h2 className="font-display font-bold text-2xl">
                {product.category.slug === "perfumaria" || product.category.slug === "body-splash"
                  ? "Notas"
                  : "Ingredientes e composição"}
              </h2>
              <p className="text-ink-soft leading-relaxed">{product.notes}</p>
            </section>
          )}

          {product.howToUse && (
            <section className="space-y-3">
              <h2 className="font-display font-bold text-2xl">Como usar</h2>
              <p className="text-ink-soft leading-relaxed">{product.howToUse}</p>
            </section>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-20">
          <SectionHeading
            title="Combina com"
            subtitle={`Mais de ${product.category.name}`}
            href={`/categoria/${product.category.slug}`}
          />
          <LiveProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
