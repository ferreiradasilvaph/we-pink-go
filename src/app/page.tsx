import { Hero } from "@/components/home/Hero";
import { CategoryTiles } from "@/components/home/CategoryTiles";
import { Benefits } from "@/components/home/Benefits";
import { DuoBanner } from "@/components/home/DuoBanner";
import { ProductGrid } from "@/components/product/ProductGrid";
import { SectionHeading } from "@/components/product/SectionHeading";
import { getCategories, getFeaturedProducts, getProductsByCategory, getProductBySlug } from "@/lib/catalog";

export default async function HomePage() {
  const [
    categories,
    featured,
    splashes,
    perfumes,
    creams,
    bath,
    hair,
    heroProduct,
    cleanBar,
    silkCream,
    heroBack,
    heroFront,
  ] = await Promise.all([
      getCategories(),
      getFeaturedProducts(8),
      getProductsByCategory("body-splash", 4),
      getProductsByCategory("perfumaria", 4),
      getProductsByCategory("body-cream"),
      getProductsByCategory("bath-body"),
      getProductsByCategory("hair"),
      getProductBySlug("heaven-desodorante-colonia"),
      getProductBySlug("clean-bar-one-touch-silk"),
      getProductBySlug("body-cream-one-touch-silk"),
      getProductBySlug("body-splash-ruby-rhodolite"),
      getProductBySlug("perfect-pear-desodorante-colonia"),
    ]);

  const body = [...creams, ...bath, ...hair];

  return (
    <div className="space-y-20 pb-10">
      <Hero product={heroProduct} satellites={[heroBack, heroFront]} />

      <CategoryTiles categories={categories} />

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          title="Os mais amados"
          subtitle="O que sai da prateleira antes de a gente repor"
          href="/produtos"
        />
        <ProductGrid products={featured} priorityCount={4} />
      </section>

      <Benefits />

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          title="Body splash por R$ 29,90"
          subtitle="Quatro brumas de 200ml para borrifar sem moderação"
          href="/categoria/body-splash"
        />
        <ProductGrid products={splashes} />
      </section>

      <DuoBanner
        eyebrow="A dupla One Touch Silk"
        title="Do banho ao abraço"
        text="Clean Bar na água, Body Cream na pele seca. Baunilha, morango e rosa em duas camadas que se completam e duram o dia inteiro."
        items={[cleanBar, silkCream]}
      />

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          title="Perfumaria"
          subtitle="Quatro colônias de 100ml com fixação de verdade"
          href="/categoria/perfumaria"
        />
        <ProductGrid products={perfumes} />
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          title="Corpo & cabelo"
          subtitle="Cremes, espuma, manteiga, sabonete e o shampoo a seco que salva o dia"
          href="/produtos"
        />
        <ProductGrid products={body} />
      </section>
    </div>
  );
}
