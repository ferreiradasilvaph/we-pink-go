import { describe, expect, it } from "vitest";
import { filterProducts, getAllActiveProducts, sortProducts, discountPercent } from "../index";

const all = getAllActiveProducts();

describe("sortProducts", () => {
  it("menor-preco crescente e maior-preco decrescente", () => {
    const up = sortProducts(all, "menor-preco").map((p) => p.priceCents);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    const down = sortProducts(all, "maior-preco").map((p) => p.priceCents);
    expect(down).toEqual([...down].sort((a, b) => b - a));
  });

  it("desconto por percentual decrescente", () => {
    const d = sortProducts(all, "desconto").map(discountPercent);
    expect(d).toEqual([...d].sort((a, b) => b - a));
    expect(d[0]).toBeGreaterThan(0);
  });

  it("novidades = ordem inversa do catálogo (createdAt desc), como no banco", () => {
    expect(sortProducts(all, "novidades").map((p) => p.slug)).toEqual([...all].reverse().map((p) => p.slug));
  });

  it("relevância: destacados primeiro, mantendo a ordem do catálogo entre iguais", () => {
    const r = sortProducts(all, "relevancia");
    const firstPlain = r.findIndex((p) => !p.featured);
    expect(r.slice(0, firstPlain).every((p) => p.featured)).toBe(true);
    const featuredOrder = all.filter((p) => p.featured).map((p) => p.slug);
    expect(r.slice(0, firstPlain).map((p) => p.slug)).toEqual(featuredOrder);
  });

  it("não muta a lista original", () => {
    const before = all.map((p) => p.slug);
    sortProducts(all, "maior-preco");
    expect(all.map((p) => p.slug)).toEqual(before);
  });
});

describe("filterProducts", () => {
  it("casa por nome sem diferenciar maiúsculas e ignora espaços", () => {
    expect(filterProducts(all, "  fatal ").map((p) => p.slug)).toContain("body-butter-fatal-black-for-her");
  });

  it("q vazio ou undefined devolve tudo", () => {
    expect(filterProducts(all, "")).toHaveLength(all.length);
    expect(filterProducts(all, undefined)).toHaveLength(all.length);
  });
});
