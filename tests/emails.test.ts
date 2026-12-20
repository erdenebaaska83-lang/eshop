import { describe, expect, it } from "vitest";
import { render } from "@react-email/render";
import { adminAlertEmailFor } from "@/emails/admin-alert-email";
import { orderEmail, type EmailOrder, type OrderEmailKind } from "@/emails/order-email";

// Phase 9: every customer email renders to HTML + text in Mongolian, with the amounts and links it promises.
process.env.NEXT_PUBLIC_APP_URL = "https://shop.test";

const order: EmailOrder = {
  id: 1042,
  email: "buyer@shop.test",
  items: [
    { name: "Мериносын ноосон цамц", options: "Цайвар шаргал · M", qty: 1, unitPriceMnt: 245_000 },
    { name: "Толботой аяганы иж бүрдэл", options: null, qty: 2, unitPriceMnt: 105_000 },
  ],
  subtotalMnt: 455_000,
  shippingMnt: 0,
  shippingMethod: "standard",
  totalMnt: 455_000,
  refundedMnt: 105_000,
  shippingAddress: { name: "Анударь Бат", phone: "99112233", city: "Улаанбаатар", district: "Баянгол", khoroo: "3-р хороо", line1: "1-р байр, 12 тоот" },
};

describe("order emails (phase 9)", () => {
  const kinds: OrderEmailKind[] = ["confirmation", "shipped", "delivered", "refunded", "needs_refund"];

  it.each(kinds)("%s renders html and text", async (kind) => {
    const e = orderEmail(kind, order, { driver: "Болд", driverPhone: "88001122", refundMnt: 105_000, bankReference: "TX-77" });
    const html = await render(e.react);
    for (const out of [html, e.text]) {
      expect(out).toContain("ORD-1042");
      expect(out).toContain("455,000₮");
      expect(out).toContain("Сайн байна уу, Анударь");
      expect(out).toContain("https://shop.test/account/orders/1042");
      expect(out).not.toMatch(/undefined|NaN|\$\d/); // no leftover USD prices from the reference repo
    }
    expect(e.to).toBe("buyer@shop.test");
    expect(e.subject).toMatch(/^ORD-1042: /);
    expect(html).toContain('lang="mn"');
  });

  it("shipped shows the driver, refunded shows amount and bank reference, others don't", async () => {
    const shipped = orderEmail("shipped", order, { driver: "Болд", driverPhone: "88001122" });
    expect(shipped.text).toContain("Жолооч: Болд, утас 88001122");
    const refunded = orderEmail("refunded", order, { refundMnt: 105_000, bankReference: "TX-77" });
    expect(await render(refunded.react)).toContain("TX-77");
    expect(refunded.text).toContain("Буцаасан дүн: 105,000₮");
    expect(orderEmail("delivered", order).text).not.toContain("Жолооч");
  });

  it("admin alert renders with a dashboard link", async () => {
    const a = adminAlertEmailFor("ebarimt:INSUFFICIENT_BALANCE", "Үлдэгдэл хүрэлцэхгүй байна.");
    expect(a.subject).toContain("Анхааруулга");
    const html = await render(a.react);
    expect(html).toContain("https://shop.test/admin");
    expect(html).toContain("Үлдэгдэл хүрэлцэхгүй байна.");
  });
});
