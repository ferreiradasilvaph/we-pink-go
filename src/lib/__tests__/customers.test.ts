import { describe, expect, it } from "vitest";
import {
  normalizeEmail,
  parseCustomerListParams,
  buildCustomerWhere,
  CUSTOMER_STATUSES,
  CUSTOMER_PAGE_SIZE,
} from "@/lib/customers";
import { newsletterSchema } from "@/lib/validation";

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Maria@Exemplo.COM ")).toBe("maria@exemplo.com");
  });
});

describe("parseCustomerListParams", () => {
  it("defaults to page 1 with no filters", () => {
    expect(parseCustomerListParams({})).toEqual({ q: "", status: "", source: "", page: 1, pageSize: CUSTOMER_PAGE_SIZE });
  });

  it("reads q, status, source and page from the URL", () => {
    expect(parseCustomerListParams({ q: " ana ", status: "VIP", source: "newsletter", page: "3" })).toEqual({
      q: "ana",
      status: "VIP",
      source: "newsletter",
      page: 3,
      pageSize: CUSTOMER_PAGE_SIZE,
    });
  });

  it("ignores unknown status, bad pages and array values", () => {
    expect(parseCustomerListParams({ status: "HACK", source: "x", page: "-2", q: ["a", "b"] })).toEqual({
      q: "",
      status: "",
      source: "",
      page: 1,
      pageSize: CUSTOMER_PAGE_SIZE,
    });
    expect(parseCustomerListParams({ page: "abc" }).page).toBe(1);
  });
});

describe("buildCustomerWhere", () => {
  it("is empty without filters", () => {
    expect(buildCustomerWhere(parseCustomerListParams({}))).toEqual({});
  });

  it("searches name, email, phone and cpf, case-insensitively", () => {
    const where = buildCustomerWhere(parseCustomerListParams({ q: "Ma" }));
    expect(where.OR).toEqual([
      { name: { contains: "Ma", mode: "insensitive" } },
      { email: { contains: "ma" } },
      { phone: { contains: "Ma" } },
      { cpf: { contains: "Ma" } },
    ]);
  });

  it("filters by status and source", () => {
    expect(buildCustomerWhere(parseCustomerListParams({ status: "CONTACTED", source: "checkout" }))).toEqual({
      status: "CONTACTED",
      source: "checkout",
    });
  });

  it("exposes the known statuses", () => {
    expect(CUSTOMER_STATUSES).toEqual(["NEW", "CONTACTED", "VIP", "BLOCKED"]);
  });
});

describe("newsletterSchema", () => {
  it("accepts a normal e-mail and lowercases it", () => {
    const r = newsletterSchema.safeParse({ email: " Ana@Exemplo.com ", website: "" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe("ana@exemplo.com");
  });

  it("rejects an invalid e-mail", () => {
    expect(newsletterSchema.safeParse({ email: "nope", website: "" }).success).toBe(false);
  });

  it("rejects when the honeypot is filled", () => {
    expect(newsletterSchema.safeParse({ email: "a@b.co", website: "http://spam" }).success).toBe(false);
  });
});
