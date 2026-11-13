import { describe, expect, it } from "vitest";
import { isCrossApp, isLojaPath } from "../components/AppLink";

describe("isLojaPath", () => {
  it.each(["/checkout", "/checkout?x=1", "/pedido/1", "/admin", "/api/newsletter", "/loja-assets/_next/a.js"])("%s é da loja", (h) =>
    expect(isLojaPath(h)).toBe(true),
  );
  it.each(["/", "/produto/x", "/busca?q=a", "/carrinho", "/checkoutx", "/pedidos"])("%s é da vitrine", (h) =>
    expect(isLojaPath(h)).toBe(false),
  );
});

describe("isCrossApp", () => {
  it("na vitrine, só caminhos da loja cruzam", () => {
    expect(isCrossApp("vitrine", "/checkout")).toBe(true);
    expect(isCrossApp("vitrine", "/produto/x")).toBe(false);
  });
  it("na loja, só caminhos da vitrine cruzam", () => {
    expect(isCrossApp("loja", "/produto/x")).toBe(true);
    expect(isCrossApp("loja", "/busca?q=a")).toBe(true);
    expect(isCrossApp("loja", "/pedido/1")).toBe(false);
  });
  it("URLs absolutas sempre cruzam; sem app, nunca", () => {
    expect(isCrossApp("vitrine", "https://x.test/")).toBe(true);
    expect(isCrossApp(null, "/checkout")).toBe(false);
  });
});
