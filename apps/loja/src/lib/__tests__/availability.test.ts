import { describe, expect, it } from "vitest";
import { parseSlugs, MAX_AVAILABILITY_SLUGS } from "@/lib/availability";

describe("parseSlugs", () => {
  it("separa por vírgula, remove vazios e repetidos", () => {
    expect(parseSlugs("a,b,,a, c ")).toEqual(["a", "b", "c"]);
  });

  it("devolve vazio para null", () => {
    expect(parseSlugs(null)).toEqual([]);
  });

  it("limita a 50 slugs", () => {
    const many = Array.from({ length: 60 }, (_, i) => `s${i}`).join(",");
    expect(parseSlugs(many)).toHaveLength(MAX_AVAILABILITY_SLUGS);
    expect(MAX_AVAILABILITY_SLUGS).toBe(50);
  });

  it("rejeita slugs com caracteres fora de [a-z0-9-]", () => {
    expect(parseSlugs("ok-1,Nao,x y,../etc")).toEqual(["ok-1"]);
  });
});
