import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Invoice, Receipt } from "@/lib/verifymn";

// Plan §6 test 8 (refund part) + phase 6: refunds are recorded atomically, never exceed what was paid, can't reuse a
// bank reference, restock at most what was bought, and the eBarimt is returned / re-issued for the amount kept.
// Verify.MN, email and alerts are faked; Postgres is real. Everything created here is deleted in afterAll.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
Object.assign(process.env, { VERIFY_MN_MODE: "mock", VERIFY_MN_CALLBACK_SECRET: `test-${randomUUID()}`, NEXT_PUBLIC_APP_URL: "https://shop.test" });

const fake = vi.hoisted(() => ({
  invoices: new Map<string, Invoice>(),
  receipts: [] as { key: string; body: string }[],
  cancels: [] as string[],
  cancelFail: [] as Error[],
  emails: [] as { to: string; idempotencyKey: string }[],
}));

vi.mock("@/lib/verifymn", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/verifymn")>();
  return {
    ...real,
    isMock: () => true,
    createInvoice: vi.fn(async (key: string, body: string) => {
      const { amount, description } = JSON.parse(body);
      const inv: Invoice = { invoiceId: `inv-${key}`, status: "OPEN", amount, description, qrText: "QR", qrImage: "PNG", urls: [], expiresAt: new Date(Date.now() + 864e5).toISOString() };
      if (!fake.invoices.has(inv.invoiceId)) fake.invoices.set(inv.invoiceId, inv);
      return { ...fake.invoices.get(inv.invoiceId)! };
    }),
    getInvoice: vi.fn(async (id: string) => ({ ...(fake.invoices.get(id) ?? { invoiceId: id, status: "OPEN", amount: 0, description: "", expiresAt: new Date(Date.now() + 864e5).toISOString() }) })),
    createReceipt: vi.fn(async (key: string, body: string): Promise<Receipt> => {
      fake.receipts.push({ key, body });
      const ddtd = key.replace(/\D/g, "").padStart(33, "7");
      return { ddtd, status: "ISSUED", amount: JSON.parse(body).amount, vat: 1, lottery: "TT 1", qrData: "qr", date: "2026-12-18 10:00:00" };
    }),
    cancelReceipt: vi.fn(async (ddtd: string) => {
      fake.cancels.push(ddtd);
      const fail = fake.cancelFail.shift();
      if (fail) throw fail;
      return { ddtd, status: "RETURNED" as const };
    }),
  };
});
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async (m: { to: string; idempotencyKey: string }) => {
    fake.emails.push({ to: m.to, idempotencyKey: m.idempotencyKey });
    return { sent: true, id: `email-${fake.emails.length}` };
  }),
  adminAlertEmail: () => "admin@shop.test",
}));
vi.mock("@/server/ops", () => ({ alertAdmin: vi.fn(async () => ({ emailed: true })), rateLimit: vi.fn(async () => true) }));

async function load() {
  // Sequential: the async vi.mock factory must settle before modules importing the mocked one load.
  const verify = await import("@/lib/verifymn");
  const { db } = await import("@/db");
  const s = await import("@/db/schema");
  const drizzle = await import("drizzle-orm");
  const checkout = await import("@/server/checkout");
  const payments = await import("@/server/payments");
  const refunds = await import("@/server/refunds");
  return { db, s, ...drizzle, checkout, payments, refunds, verify };
}
let m: Awaited<ReturnType<typeof load>>;
const run = randomUUID().slice(0, 8);
const users: string[] = [];
let categoryId: number;
let productId: number;

const details = {
  address: { name: "Тест", phone: "99112233", city: "Улаанбаатар", district: "Баянгол", khoroo: "3-р хороо", line1: "1-р байр" },
  shippingMethod: "standard" as const,
  ebarimtType: "citizen" as const,
};

async function newVariant(stock: number, priceMnt = 100_000) {
  const [v] = await m.db
    .insert(m.s.productVariants)
    .values({ productId, sku: `RF-${run}-${randomUUID().slice(0, 6)}`, size: randomUUID().slice(0, 6), priceMnt, stock, lowStockThreshold: 0 })
    .returning({ id: m.s.productVariants.id });
  return v.id;
}
async function newUser() {
  const email = `refund-test-${randomUUID()}@example.com`;
  const res = await m.db.execute<{ id: string }>(m.sql`insert into neon_auth."user" (name, email, "emailVerified") values ('Refund test', ${email}, false) returning id`);
  users.push(res.rows[0].id);
  return { id: res.rows[0].id, email };
}
/** A paid order (qty 2 of a 100,000₮ variant + 5,000₮ shipping = 205,000₮) with its eBarimt seq 1 issued. */
async function paidOrder(variantId: number, qty = 2) {
  const user = await newUser();
  const [c] = await m.db.insert(m.s.carts).values({ userId: user.id }).returning({ id: m.s.carts.id });
  await m.db.insert(m.s.cartItems).values({ cartId: c.id, variantId, qty });
  const { orderId } = await m.checkout.createOrder(user, c.id, details);
  await m.checkout.ensureInvoice(orderId, { backoffMs: [0] });
  const [p] = await m.db.select().from(m.s.payments).where(m.eq(m.s.payments.orderId, orderId));
  const inv = fake.invoices.get(p.invoiceId!)!;
  fake.invoices.set(inv.invoiceId, { ...inv, status: "PAID", paidAt: new Date().toISOString() });
  const r = await m.payments.refreshPayment(orderId, "poll");
  await m.payments.afterPaid(r!);
  return { orderId, user };
}
const orderOf = async (id: number) => (await m.db.select().from(m.s.orders).where(m.eq(m.s.orders.id, id)))[0];
const stockOf = async (id: number) => (await m.db.select({ n: m.s.productVariants.stock }).from(m.s.productVariants).where(m.eq(m.s.productVariants.id, id)))[0].n;
const receiptsOf = (orderId: number) => m.db.select().from(m.s.ebarimtReceipts).where(m.eq(m.s.ebarimtReceipts.orderId, orderId)).orderBy(m.s.ebarimtReceipts.seq);
const itemsOf = (orderId: number) => m.db.select().from(m.s.orderItems).where(m.eq(m.s.orderItems.orderId, orderId));
const ref = () => `TX-${randomUUID()}`;
const refund = (orderId: number, amountMnt: number, extra: Partial<Parameters<typeof m.refunds.recordRefund>[0]> = {}) =>
  m.refunds.recordRefund({ orderId, amountMnt, bankReference: ref(), reason: "Тест", restock: [], actor: "Админ", ...extra });

describe.skipIf(!url)("refunds + eBarimt adjustments (phase 6)", { timeout: 120_000 }, () => {
  beforeAll(async () => {
    m = await load();
    const [c] = await m.db.insert(m.s.categories).values({ slug: `rtest-${run}`, name: "Тест", imageUrl: "/x.svg", position: 999 }).returning({ id: m.s.categories.id });
    categoryId = c.id;
    const [p] = await m.db.insert(m.s.products).values({ slug: `rtest-${run}`, name: `Буцаалт тест ${run}`, categoryId, status: "active" }).returning({ id: m.s.products.id });
    productId = p.id;
  });

  beforeEach(() => {
    fake.receipts.length = fake.cancels.length = fake.cancelFail.length = fake.emails.length = 0;
  });

  afterAll(async () => {
    if (!m) return;
    const { db, sql } = m;
    const ids = `{${users.join(",")}}`;
    const orderIds = sql`(select id from orders where user_id = any(${ids}::uuid[]))`;
    for (const t of ["payment_events", "ebarimt_receipts", "refunds", "payments"]) await db.execute(sql`delete from ${sql.identifier(t)} where order_id in ${orderIds}`);
    await db.execute(sql`delete from orders where user_id = any(${ids}::uuid[])`);
    await db.execute(sql`delete from neon_auth."user" where id = any(${ids}::uuid[])`);
    if (productId) await db.execute(sql`delete from products where id = ${productId}`);
    if (categoryId) await db.execute(sql`delete from categories where id = ${categoryId}`);
  });

  it("two admins refunding at once can never return more than was paid", async () => {
    const v = await newVariant(10);
    const { orderId } = await paidOrder(v);
    const total = (await orderOf(orderId)).totalMnt;
    const share = Math.ceil(total * 0.6);
    const results = await Promise.allSettled([refund(orderId, share), refund(orderId, share)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r): r is PromiseRejectedResult => r.status === "rejected")!;
    expect(rejected.reason).toBeInstanceOf(m.refunds.RefundError);
    const o = await orderOf(orderId);
    expect(o.refundedMnt).toBe(share);
    expect(o.status).toBe("partially_refunded");
  });

  it("a bank reference can't be recorded twice; pending orders can't be refunded", async () => {
    const v = await newVariant(10);
    const { orderId } = await paidOrder(v);
    const bankReference = ref();
    await refund(orderId, 1000, { bankReference });
    await expect(refund(orderId, 1000, { bankReference })).rejects.toThrow(/өмнө нь бүртгэгдсэн/);
    expect((await orderOf(orderId)).refundedMnt).toBe(1000);

    const user = await newUser();
    const [c] = await m.db.insert(m.s.carts).values({ userId: user.id }).returning({ id: m.s.carts.id });
    await m.db.insert(m.s.cartItems).values({ cartId: c.id, variantId: v, qty: 1 });
    const pending = await m.checkout.createOrder(user, c.id, details);
    await expect(refund(pending.orderId, 1000)).rejects.toBeInstanceOf(m.refunds.RefundError);
  });

  it("restocks at most what was bought, then a full refund marks the order refunded", async () => {
    const v = await newVariant(10);
    const { orderId } = await paidOrder(v, 2);
    expect(await stockOf(v)).toBe(8);
    const [item] = await itemsOf(orderId);
    await refund(orderId, 100_000, { restock: [{ itemId: item.id, qty: 1 }] });
    expect(await stockOf(v)).to.equal(9);
    await expect(refund(orderId, 1000, { restock: [{ itemId: item.id, qty: 2 }] })).rejects.toThrow(/хэтэрч/);
    expect(await stockOf(v)).toBe(9); // the failed refund rolled back entirely
    const o = await orderOf(orderId);
    await refund(orderId, o.totalMnt - o.refundedMnt, { restock: [{ itemId: item.id, qty: 1 }] });
    expect(await stockOf(v)).toBe(10);
    expect((await orderOf(orderId)).status).toBe("refunded");
    expect((await itemsOf(orderId))[0].restockedQty).toBe(2);
    await expect(refund(orderId, 1)).rejects.toBeInstanceOf(m.refunds.RefundError); // nothing left to refund
  });

  it("partial refund returns the eBarimt and re-issues it for the amount kept; full refund just returns it", async () => {
    const v = await newVariant(10);
    const { orderId } = await paidOrder(v);
    let receipts = await receiptsOf(orderId);
    expect(receipts.map((r) => [r.seq, r.status])).toEqual([[1, "issued"]]);
    const total = (await orderOf(orderId)).totalMnt;

    await refund(orderId, 100_000);
    // Two admins pressing "fix receipt" at once: one cancel + one new receipt.
    const [a, b] = await Promise.all([m.refunds.adjustReceipt(orderId), m.refunds.adjustReceipt(orderId)]);
    expect([a.ok, b.ok]).toContain(true);
    receipts = await receiptsOf(orderId);
    expect(receipts.map((r) => [r.seq, r.status, r.amountMnt])).toEqual([
      [1, "returned", total],
      [2, "issued", total - 100_000],
    ]);
    const seq2 = fake.receipts.filter((r) => r.key === `ebarimt-${orderId}-2`);
    expect(seq2).toHaveLength(1);
    expect(JSON.parse(seq2[0].body)).toMatchObject({ amount: total - 100_000, paymentCode: "BANK_TRANSFER_QPAY" });
    expect(await m.refunds.adjustReceipt(orderId)).toMatchObject({ ok: true, action: "none" }); // already right

    await refund(orderId, total - 100_000);
    fake.cancelFail.push(new m.verify.VerifyError(409, "ALREADY_RETURNED", "returned")); // a replay counts as returned
    expect(await m.refunds.adjustReceipt(orderId)).toMatchObject({ ok: true, action: "returned" });
    receipts = await receiptsOf(orderId);
    expect(receipts.map((r) => [r.seq, r.status])).toEqual([
      [1, "returned"],
      [2, "returned"],
    ]);
  });

  it("a failed cancel keeps the receipt issued and reports why", async () => {
    const v = await newVariant(10);
    const { orderId } = await paidOrder(v);
    await refund(orderId, 50_000);
    fake.cancelFail.push(new m.verify.VerifyError(402, "INSUFFICIENT_BALANCE", "balance"));
    const res = await m.refunds.adjustReceipt(orderId);
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/INSUFFICIENT_BALANCE/);
    expect((await receiptsOf(orderId)).map((r) => [r.seq, r.status])).toEqual([[1, "issued"]]);
  });

  it("a late payment on a cancelled order is refunded without restock and the order stays cancelled", async () => {
    const v = await newVariant(1);
    const user = await newUser();
    const [c] = await m.db.insert(m.s.carts).values({ userId: user.id }).returning({ id: m.s.carts.id });
    await m.db.insert(m.s.cartItems).values({ cartId: c.id, variantId: v, qty: 1 });
    const { orderId } = await m.checkout.createOrder(user, c.id, details);
    await m.checkout.ensureInvoice(orderId, { backoffMs: [0] });
    await m.checkout.releaseOrder(orderId, "тест", "Систем");
    await m.db.update(m.s.productVariants).set({ stock: 0 }).where(m.eq(m.s.productVariants.id, v));
    const [p] = await m.db.select().from(m.s.payments).where(m.eq(m.s.payments.orderId, orderId));
    const inv = fake.invoices.get(p.invoiceId!)!;
    fake.invoices.set(inv.invoiceId, { ...inv, status: "PAID", paidAt: new Date().toISOString() });
    expect((await m.payments.refreshPayment(orderId, "poll"))?.outcome).toBe("needs_refund");

    const [item] = await itemsOf(orderId);
    await expect(refund(orderId, inv.amount, { restock: [{ itemId: item.id, qty: 1 }] })).rejects.toThrow(/нөөцөд буцаах шаардлагагүй/);
    const r = await refund(orderId, inv.amount);
    expect(r.lateRefund).toBe(true);
    const o = await orderOf(orderId);
    expect([o.status, o.refundedMnt]).toEqual(["cancelled", inv.amount]);
    expect(await stockOf(v)).toBe(0);
  });
});
