import { describe, expect, it } from "vitest";
import {
  getAllActiveProducts,
  getCategories,
  getCategoryBySlug,
  getFeaturedProducts,
  getProductBySlug,
  getProductsByCategory,
  getRelatedProducts,
  searchProducts,
  products,
  productsAwaitingPhotos,
  IMAGES,
  productId,
  categoryId,
} from "../index";

describe("ids determinísticos", () => {
  it("gera prod_<slug> e cat_<slug>", () => {
    expect(productId("x")).toBe("prod_x");
    expect(categoryId("y")).toBe("cat_y");
  });

  it("produto e categoria carregam os ids e as fotos da pasta", () => {
    const p = getProductBySlug("body-butter-fatal-black-for-her")!;
    expect(p.id).toBe("prod_body-butter-fatal-black-for-her");
    expect(p.categoryId).toBe("cat_bath-body");
    expect(p.category.id).toBe("cat_bath-body");
    expect(p.category.slug).toBe("bath-body");
    expect(p.gallery.length).toBeGreaterThan(0);
    expect(p.gallery[0]).toMatch(/^\/images\/id-15\//);
    expect(p.image).toBe(p.gallery[0]);
    expect(p.active).toBe(true);
    expect(p.stock).toBe(100);
  });

  it("devolve null para slug desconhecido", () => {
    expect(getProductBySlug("nao-existe")).toBeNull();
    expect(getCategoryBySlug("nao-existe")).toBeNull();
  });
});

describe("listas", () => {
  it("categorias em sortOrder", () => {
    const c = getCategories();
    expect(c.map((x) => x.slug)).toEqual([
      "perfumaria",
      "body-splash",
      "body-cream",
      "bath-body",
      "hair",
      "skincare",
      "make",
      "the-cream",
      "kits",
      "roll-on",
    ]);
  });

  it("featured respeita o limite e só traz destacados", () => {
    const f = getFeaturedProducts(3);
    expect(f).toHaveLength(3);
    expect(f.every((p) => p.featured)).toBe(true);
  });

  it("por categoria, na ordem do catálogo, com limite opcional", () => {
    const all = getProductsByCategory("perfumaria");
    expect(all.length).toBeGreaterThan(1);
    expect(all.every((p) => p.category.slug === "perfumaria")).toBe(true);
    expect(getProductsByCategory("perfumaria", 1)).toEqual([all[0]]);
  });

  it("todos os ativos são os produtos com foto", () => {
    expect(getAllActiveProducts()).toHaveLength(products.length);
    expect(products.length).toBeGreaterThan(15);
  });

  it("relacionados excluem o próprio e ficam na mesma categoria", () => {
    const p = getProductBySlug("heaven-desodorante-colonia")!;
    const rel = getRelatedProducts(p, 4);
    expect(rel.some((r) => r.id === p.id)).toBe(false);
    expect(rel.every((r) => r.categoryId === p.categoryId)).toBe(true);
    expect(rel.length).toBeLessThanOrEqual(4);
  });
});

describe("searchProducts", () => {
  it("q casa em nome, tagline, descrição ou notas, sem diferenciar maiúsculas", () => {
    const r = searchProducts({ q: "FATAL" });
    expect(r.map((p) => p.slug)).toContain("body-butter-fatal-black-for-her");
    expect(searchProducts({ q: "zzzz-nada" })).toEqual([]);
  });

  it("filtra por categoria e gênero", () => {
    expect(searchProducts({ category: "hair" }).every((p) => p.category.slug === "hair")).toBe(true);
    expect(searchProducts({ gender: "masculino" }).every((p) => p.gender === "masculino")).toBe(true);
  });

  it("ordena por preço, desconto e relevância (destacados primeiro)", () => {
    const asc = searchProducts({ sort: "menor-preco" }).map((p) => p.priceCents);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const desc = searchProducts({ sort: "maior-preco" }).map((p) => p.priceCents);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
    const disc = searchProducts({ sort: "desconto" });
    const pct = (p: (typeof disc)[number]) => (p.compareAtPriceCents ? 1 - p.priceCents / p.compareAtPriceCents : 0);
    expect(disc.map(pct)).toEqual([...disc.map(pct)].sort((a, b) => b - a));
    const rel = searchProducts({});
    const firstNonFeatured = rel.findIndex((p) => !p.featured);
    expect(rel.slice(0, firstNonFeatured).every((p) => p.featured)).toBe(true);
  });
});

describe("produtos aguardando fotos", () => {
  it("só entra na loja e no seed quem tem foto na pasta", () => {
    expect(products.every((p) => (IMAGES[p.folder] ?? []).length > 0)).toBe(true);
    expect(productsAwaitingPhotos.every((p) => getProductBySlug(p.slug) === null)).toBe(true);
    expect(getAllActiveProducts()).toHaveLength(products.length);
  });

  it("slugs e pastas não se repetem no cadastro completo", () => {
    const all = [...products, ...productsAwaitingPhotos];
    expect(new Set(all.map((p) => p.slug)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.folder)).size).toBe(all.length);
  });
});
