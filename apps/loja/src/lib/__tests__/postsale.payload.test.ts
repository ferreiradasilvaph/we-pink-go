import { describe, expect, it } from "vitest";
import { buildOrderPaidPayload, type PostsaleOrder } from "@/lib/postsale";

const order: PostsaleOrder = {
  id: "ord_1",
  number: "PG-ABC123",
  accessToken: "tok_secret",
  status: "PAID",
  customerName: "Maria Clara Souza",
  customerEmail: "maria@example.com",
  customerCpf: "12345678909",
  customerPhone: "(11) 98888-7777",
  zip: "01310-100",
  street: "Av. Paulista",
  streetNumber: "1000",
  complement: "ap 12",
  district: "Bela Vista",
  city: "São Paulo",
  state: "SP",
  subtotalCents: 15980,
  shippingCents: 1990,
  discountCents: 0,
  totalCents: 17970,
  currency: "BRL",
  createdAt: new Date("2026-11-13T12:00:00Z"),
  paidAt: new Date("2026-11-13T12:05:00Z"),
  items: [
    { name: "Perfume Pink", volume: "100ml", quantity: 2, priceCents: 7990, image: "/images/pink.jpg" },
  ],
  payments: [
    { status: "PAID", method: "pix", installments: 1, cardBrand: null, cardLast4: null, paidAt: new Date("2026-11-13T12:05:00Z") },
  ],
};

const opts = { siteUrl: "https://www.we-pink-rosa.com.br", storeName: "PinkGo", sentAt: new Date("2026-11-13T12:06:00Z") };

describe("buildOrderPaidPayload", () => {
  it("identifies the event and the store", () => {
    const p = buildOrderPaidPayload(order, opts);
    expect(p.event).toBe("order.paid");
    expect(p.test).toBe(false);
    expect(p.sentAt).toBe("2026-11-13T12:06:00.000Z");
    expect(p.store).toEqual({ name: "PinkGo", url: "https://www.we-pink-rosa.com.br" });
  });

  it("links the customer's secret order page", () => {
    const p = buildOrderPaidPayload(order, opts);
    expect(p.order.trackingUrl).toBe("https://www.we-pink-rosa.com.br/pedido/ord_1?t=tok_secret");
  });

  it("carries order totals both in cents and formatted", () => {
    const p = buildOrderPaidPayload(order, opts);
    expect(p.order.number).toBe("PG-ABC123");
    expect(p.order.totalCents).toBe(17970);
    expect(p.order.totalFormatted).toMatch(/^R\$\s179,70$/);
    expect(p.order.shippingFormatted).toMatch(/^R\$\s19,90$/);
    expect(p.order.paidAt).toBe("2026-11-13T12:05:00.000Z");
  });

  it("lists items with absolute image URLs", () => {
    const p = buildOrderPaidPayload(order, opts);
    expect(p.order.items).toEqual([
      {
        name: "Perfume Pink",
        volume: "100ml",
        quantity: 2,
        priceCents: 7990,
        priceFormatted: expect.stringMatching(/^R\$\s79,90$/),
        image: "https://www.we-pink-rosa.com.br/images/pink.jpg",
      },
    ]);
  });

  it("exposes the customer with first name and E.164 phone, without CPF", () => {
    const p = buildOrderPaidPayload(order, opts);
    expect(p.customer).toEqual({
      name: "Maria Clara Souza",
      firstName: "Maria",
      email: "maria@example.com",
      phone: "(11) 98888-7777",
      phoneE164: "+5511988887777",
    });
    expect(JSON.stringify(p)).not.toContain("12345678909");
  });

  it("does not double the country code when the phone already has it", () => {
    const p = buildOrderPaidPayload({ ...order, customerPhone: "+55 11 98888-7777" }, opts);
    expect(p.customer.phoneE164).toBe("+5511988887777");
  });

  it("includes the shipping address", () => {
    const p = buildOrderPaidPayload(order, opts);
    expect(p.order.shippingAddress).toEqual({
      zip: "01310-100",
      street: "Av. Paulista",
      number: "1000",
      complement: "ap 12",
      district: "Bela Vista",
      city: "São Paulo",
      state: "SP",
    });
  });

  it("summarizes the paid payment", () => {
    const p = buildOrderPaidPayload(order, opts);
    expect(p.payment).toEqual({
      method: "pix",
      installments: 1,
      cardBrand: null,
      cardLast4: null,
      paidAt: "2026-11-13T12:05:00.000Z",
    });
  });

  it("returns null payment when none is paid", () => {
    const p = buildOrderPaidPayload({ ...order, payments: [] }, opts);
    expect(p.payment).toBeNull();
  });
});
