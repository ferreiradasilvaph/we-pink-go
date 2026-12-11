import { Hero } from "@pinkgo/shared/ui/components/home/Hero";
import { HeroBanner } from "@pinkgo/shared/ui/components/home/HeroBanner";
import { CategoryTiles } from "@pinkgo/shared/ui/components/home/CategoryTiles";
import { Benefits } from "@pinkgo/shared/ui/components/home/Benefits";
import { DuoBanner } from "@pinkgo/shared/ui/components/home/DuoBanner";
import { SectionHeading } from "@pinkgo/shared/ui/components/product/SectionHeading";
import {
  getCategories,
  getFeaturedProducts,
  getProductsByCategory,
  getProductBySlug,
  getAllActiveProducts,
} from "@pinkgo/shared/catalog";
import { LiveProductGrid } from "@/components/availability/LiveProductGrid";

export default function HomePage() {
  const categories = getCategories();
  const featured = getFeaturedProducts(8);
  const splashes = getProductsByCategory("body-splash", 4);
  const perfumes = getProductsByCategory("perfumaria", 4);
  const allProducts = getAllActiveProducts();
  const body = [...getProductsByCategory("body-cream"), ...getProductsByCategory("bath-body"), ...getProductsByCategory("hair")];
  const cleanBar = getProductBySlug("clean-bar-one-touch-silk");
  const silkCream = getProductBySlug("body-cream-one-touch-silk");

  // Banner do topo: alterna entre os kits que têm colônia, body splash e body cream da mesma linha no
  // catálogo. Sem nenhum kit assim, volta o hero antigo.
  const heroSlides = getProductsByCategory("kits").flatMap((kit) => {
    const line = kit.slug.replace(/^kit-linha-/, "");
    const items = [
      getProductBySlug(`${line}-desodorante-colonia`),
      getProductBySlug(`body-splash-${line}-desodorante-colonia`),
      getProductBySlug(`body-cream-${line}-desodorante-hidratante`) ?? getProductBySlug(`body-cream-${line}`),
    ].filter((p) => p !== null);
    return line !== kit.slug && items.length === 3 ? [{ kit, items }] : [];
  });

  return (
    <div className="space-y-20 pb-10">
      {heroSlides.length > 0 ? (
        <HeroBanner slides={heroSlides} />
      ) : (
        <Hero products={allProducts} productCount={allProducts.length} categoryCount={categories.length} />
      )}

      <CategoryTiles categories={categories} />

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          title="Os mais amados"
          subtitle="O que sai da prateleira antes de a gente repor"
          href="/produtos"
        />
        <LiveProductGrid products={featured} priorityCount={4} />
      </section>

      <Benefits />

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          title="Body splash por R$ 29,90"
          subtitle="Quatro brumas de 200ml para borrifar sem moderação"
          href="/categoria/body-splash"
        />
        <LiveProductGrid products={splashes} />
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
        <LiveProductGrid products={perfumes} />
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          title="Corpo & cabelo"
          subtitle="Cremes, espuma, manteiga, sabonete e o shampoo a seco que salva o dia"
          href="/produtos"
        />
        <LiveProductGrid products={body} />
      </section>
    </div>
  );
}
