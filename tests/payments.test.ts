import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Invoice, Receipt } from "@/lib/verifymn";

// Plan §6: the required payment tests. Verify.MN, email and admin alerts are faked; Postgres is real.
// Every row this file creates (a test category/product, temporary neon_auth users and their carts/orders/payments)
// is deleted in afterAll. Uses DATABASE_URL_TEST when set (a Neon test branch), else DATABASE_URL.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
// Test-only values generated per run (not real secrets).
const SECRET = `test-${randomUUID()}`;
const PREVIOUS = `prev-${randomUUID()}`;
Object.assign(process.env, {
  VERIFY_MN_MODE: "mock",
  VERIFY_MN_CALLBACK_SECRET: SECRET,
  VERIFY_MN_CALLBACK_SECRET_PREVIOUS: PREVIOUS,
  NEXT_PUBLIC_APP_URL: "https://shop.test",
});

/* ---------- fakes ---------- */
const fake = vi.hoisted(() => ({
  invoices: new Map<string, Invoice>(),
  createCalls: [] as { key: string; body: string }[],
  createFail: [] as Error[],
  receiptCalls: [] as { key: string; body: string }[],
  receiptFail: [] as Error[],
  emails: [] as { to: string; idempotencyKey: string }[],
  alerts: [] as { kind: string; message: string }[],
}));

vi.mock("@/lib/verifymn", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/verifymn")>();
  return {
    ...real,
    isMock: () => true,
    createInvoice: vi.fn(async (key: string, body: string) => {
      fake.createCalls.push({ key, body });
      const fail = fake.createFail.shift();
      if (fail) throw fail;
      const invoiceId = `inv-${key}`;
      const { amount, description } = JSON.parse(body);
      if (!fake.invoices.has(invoiceId)) {
        fake.invoices.set(invoiceId, { invoiceId, status: "OPEN", amount, description, qrText: "QR", qrImage: "PNG", urls: [], expiresAt: new Date(Date.now() + 864e5).toISOString() });
      }
      return { ...fake.invoices.get(invoiceId)! };
    }),
    // Unknown invoices (anything else open in the dev DB) simply look unpaid, so reconcile() leaves them alone.
    getInvoice: vi.fn(async (id: string) => ({ ...(fake.invoices.get(id) ?? { invoiceId: id, status: "OPEN", amount: 0, description: "", expiresAt: new Date(Date.now() + 864e5).toISOString() }) })),
    createReceipt: vi.fn(async (key: string, body: string): Promise<Receipt> => {
      fake.receiptCalls.push({ key, body });
      const fail = fake.receiptFail.shift();
      if (fail) throw fail;
      return { ddtd: key.replace(/\D/g, "").padStart(33, "9"), status: "ISSUED", amount: JSON.parse(body).amount, vat: 1, lottery: "TT 12345678", qrData: "qr", date: "2026-12-18 10:00:00" };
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
vi.mock("@/server/ops", () => ({
  alertAdmin: vi.fn(async (kind: string, message: string) => {
    fake.alerts.push({ kind, message });
    return { emailed: true };
  }),
  rateLimit: vi.fn(async () => true),
}));

/* ---------- fixtures ---------- */
type Mods = Awaited<ReturnType<typeof load>>;
async function load() {
  // Sequential on purpose: the async vi.mock factory must settle before any module that imports the mocked one loads
  // (with parallel imports, checkout.ts was handed the real Verify.MN module).
  const verify = await import("@/lib/verifymn");
  const { db } = await import("@/db");
  const s = await import("@/db/schema");
  const drizzle = await import("drizzle-orm");
  const checkout = await import("@/server/checkout");
  const payments = await import("@/server/payments");
  const status = await import("@/server/order-status");
  return { db, s, ...drizzle, checkout, payments, status, verify };
}
let m: Mods;
const run = randomUUID().slice(0, 8);
const users: string[] = [];
let categoryId: number;
let productId: number;

const details = {
  address: { name: "Тест Хэрэглэгч", phone: "99112233", city: "Улаанбаатар", district: "Баянгол", khoroo: "3-р хороо", line1: "10-р байр, 2 орц, 15 тоот" },
  shippingMethod: "standard" as const,
  ebarimtType: "citizen" as const,
};

async function newVariant(stock: number, priceMnt = 120_000) {
  const [v] = await m.db
    .insert(m.s.productVariants)
    .values({ productId, sku: `TEST-${run}-${randomUUID().slice(0, 6)}`, size: randomUUID().slice(0, 6), priceMnt, stock, lowStockThreshold: 0 })
    .returning({ id: m.s.productVariants.id });
  return v.id;
}
async function newUser() {
  const email = `pay-test-${randomUUID()}@example.com`;
  const res = await m.db.execute<{ id: string }>(m.sql`insert into neon_auth."user" (name, email, "emailVerified") values ('Pay test', ${email}, false) returning id`);
  users.push(res.rows[0].id);
  return { id: res.rows[0].id, email };
}
async function cartWith(userId: string, variantId: number, qty = 1) {
  const [c] = await m.db.insert(m.s.carts).values({ userId }).returning({ id: m.s.carts.id });
  await m.db.insert(m.s.cartItems).values({ cartId: c.id, variantId, qty });
  return c.id;
}
/** A pending order with an open invoice, for a fresh user. */
async function openOrder(variantId: number, qty = 1) {
  const user = await newUser();
  const { orderId } = await m.checkout.createOrder(user, await cartWith(user.id, variantId, qty), details);
  expect(await m.checkout.ensureInvoice(orderId, { backoffMs: [0] })).toEqual({ ok: true });
  const [p] = await m.db.select().from(m.s.payments).where(m.eq(m.s.payments.orderId, orderId));
  return { user, orderId, payment: p };
}
const stockOf = async (variantId: number) => (await m.db.select({ n: m.s.productVariants.stock }).from(m.s.productVariants).where(m.eq(m.s.productVariants.id, variantId)))[0].n;
const orderOf = async (id: number) => (await m.db.select().from(m.s.orders).where(m.eq(m.s.orders.id, id)))[0];
const paymentOf = async (orderId: number) => (await m.db.select().from(m.s.payments).where(m.eq(m.s.payments.orderId, orderId)).orderBy(m.desc(m.s.payments.id)))[0];
const pay = (invoiceId: string, amount?: number) => {
  const inv = fake.invoices.get(invoiceId)!;
  fake.invoices.set(invoiceId, { ...inv, status: "PAID", amount: amount ?? inv.amount, paidAt: new Date().toISOString() });
};
const callbackPath = (orderId: number, inv: Invoice) =>
  `/api/verify/qpay/callback?${new URLSearchParams({ order: String(orderId), invoiceId: inv.invoiceId, status: "PAID", amount: String(inv.amount), paidAt: inv.paidAt ?? "" })}`;
const signed = (path: string, secret = SECRET, t = Math.floor(Date.now() / 1000)) => m.verify.signCallback(path, secret, t);

describe.skipIf(!url)("payments (§6)", { timeout: 120_000 }, () => {
  beforeAll(async () => {
    m = await load();
    const [c] = await m.db
      .insert(m.s.categories)
      .values({ slug: `test-${run}`, name: "Тест", imageUrl: "/x.svg", position: 999 })
      .returning({ id: m.s.categories.id });
    categoryId = c.id;
    const [p] = await m.db
      .insert(m.s.products)
      .values({ slug: `test-${run}`, name: `Тест бараа ${run}`, categoryId, status: "active" })
      .returning({ id: m.s.products.id });
    productId = p.id;
  });

  beforeEach(() => {
    fake.createCalls.length = fake.receiptCalls.length = fake.emails.length = fake.alerts.length = 0;
    fake.createFail.length = fake.receiptFail.length = 0;
  });

  afterAll(async () => {
    if (!m) return;
    const { db, sql } = m;
    const ids = `{${users.join(",")}}`; // a Postgres array literal: drizzle would expand a JS array into a record
    const orderIds = sql`(select id from orders where user_id = any(${ids}::uuid[]))`;
    await db.execute(sql`delete from payment_events where order_id in ${orderIds}`);
    await db.execute(sql`delete from ebarimt_receipts where order_id in ${orderIds}`);
    await db.execute(sql`delete from refunds where order_id in ${orderIds}`);
    await db.execute(sql`delete from payments where order_id in ${orderIds}`);
    await db.execute(sql`delete from orders where user_id = any(${ids}::uuid[])`);
    await db.execute(sql`delete from neon_auth."user" where id = any(${ids}::uuid[])`);
    if (productId) await db.execute(sql`delete from products where id = ${productId}`);
    if (categoryId) await db.execute(sql`delete from categories where id = ${categoryId}`);
  });

  it("1. five shoppers race for the last item: exactly one order succeeds", async () => {
    const v = await newVariant(1);
    const shoppers = await Promise.all(Array.from({ length: 5 }, newUser));
    const carts = await Promise.all(shoppers.map((u) => cartWith(u.id, v)));
    const results = await Promise.allSettled(shoppers.map((u, i) => m.checkout.createOrder(u, carts[i], details)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected).toHaveLength(4);
    for (const r of rejected) expect(r.reason).toBeInstanceOf(m.checkout.CheckoutError);
    expect(await stockOf(v)).toBe(0);
  });

  it("2. duplicate callbacks + a concurrent poll: one paid event, one email, one receipt", async () => {
    const v = await newVariant(5);
    const { orderId, payment } = await openOrder(v);
    pay(payment.invoiceId!);
    const path = callbackPath(orderId, fake.invoices.get(payment.invoiceId!)!);

    const results = await Promise.all([
      m.payments.handleQpayCallback(path, signed(path)).then((r) => r.result),
      m.payments.handleQpayCallback(path, signed(path)).then((r) => r.result),
      m.payments.refreshPayment(orderId, "poll"),
    ]);
    // Each caller runs its post-payment work (what after() does), concurrently.
    await Promise.all(results.map((r) => r && m.payments.afterPaid(r)));

    expect(results.filter((r) => r?.outcome === "paid")).toHaveLength(1);
    const events = await m.db.select().from(m.s.paymentEvents).where(m.and(m.eq(m.s.paymentEvents.orderId, orderId), m.eq(m.s.paymentEvents.type, "paid")));
    expect(events).toHaveLength(1);
    const paidEvents = await m.db.select().from(m.s.orderEvents).where(m.and(m.eq(m.s.orderEvents.orderId, orderId), m.eq(m.s.orderEvents.status, "paid"), m.isNull(m.s.orderEvents.note)));
    expect(paidEvents).toHaveLength(1);
    expect(fake.emails.filter((e) => e.idempotencyKey === `order-confirmation-${orderId}`)).toHaveLength(1);
    expect(fake.receiptCalls.filter((c) => c.key === `ebarimt-${orderId}-1`)).toHaveLength(1);
    expect((await orderOf(orderId)).status).toBe("paid");
    const receipts = await m.db.select().from(m.s.ebarimtReceipts).where(m.eq(m.s.ebarimtReceipts.orderId, orderId));
    expect(receipts.map((r) => [r.status, r.lottery])).toEqual([["issued", "TT 12345678"]]);
    // The purchased line left the shopper's cart.
    expect(await m.db.select().from(m.s.cartItems).where(m.eq(m.s.cartItems.variantId, v))).toHaveLength(0);
  });

  it("3. bad or stale signatures are rejected, the previous secret works, a wrong amount never pays", async () => {
    const v = await newVariant(5);
    const a = await openOrder(v);
    pay(a.payment.invoiceId!);
    const path = callbackPath(a.orderId, fake.invoices.get(a.payment.invoiceId!)!);
    const now = Math.floor(Date.now() / 1000);

    expect((await m.payments.handleQpayCallback(path, signed(path, "wrong-secret-0000000000"))).status).toBe(401);
    expect((await m.payments.handleQpayCallback(path, signed(path, SECRET, now - 301))).status).toBe(401);
    expect((await m.payments.handleQpayCallback(path.replace(`order=${a.orderId}`, `order=${a.orderId + 1}`), signed(path))).status).toBe(401);
    expect((await m.payments.handleQpayCallback(path, null)).status).toBe(401);
    expect((await orderOf(a.orderId)).status).toBe("pending");

    const ok = await m.payments.handleQpayCallback(path, signed(path, PREVIOUS));
    expect(ok.status).toBe(200);
    expect(ok.result?.outcome).toBe("paid");

    // Amount mismatch: Verify.MN says PAID but for a different amount.
    const b = await openOrder(v);
    pay(b.payment.invoiceId!, b.payment.amountMnt - 1000);
    const pathB = callbackPath(b.orderId, fake.invoices.get(b.payment.invoiceId!)!);
    const res = await m.payments.handleQpayCallback(pathB, signed(pathB));
    expect(res.result?.outcome).toBe("mismatch");
    await m.payments.afterPaid(res.result!);
    expect((await orderOf(b.orderId)).status).toBe("pending");
    expect((await paymentOf(b.orderId)).status).toBe("amount_mismatch");
    expect(fake.alerts.some((x) => x.kind === `amount_mismatch:${b.orderId}`)).toBe(true);
  });

  it("4. no callback: the cron (reconcile) finds the payment and completes the order", async () => {
    const v = await newVariant(5);
    const { orderId, payment } = await openOrder(v);
    pay(payment.invoiceId!);
    await m.payments.reconcile({ budgetMs: 60_000, limit: 200 });
    expect((await orderOf(orderId)).status).toBe("paid");
    expect((await paymentOf(orderId)).status).toBe("paid");
    expect(fake.emails.filter((e) => e.idempotencyKey === `order-confirmation-${orderId}`)).toHaveLength(1);
    expect(fake.receiptCalls.filter((c) => c.key === `ebarimt-${orderId}-1`)).toHaveLength(1);
  });

  it("5. invoice creation times out: retried with the same key and byte-identical body, one invoice", async () => {
    const v = await newVariant(5);
    const user = await newUser();
    const { orderId } = await m.checkout.createOrder(user, await cartWith(user.id, v), details);
    fake.createFail.push(new m.verify.VerifyError(0, "TIMEOUT", "timeout"), new m.verify.VerifyError(503, "UNAVAILABLE", "down"));
    expect(await m.checkout.ensureInvoice(orderId, { backoffMs: [0] })).toEqual({ ok: true });

    const p = await paymentOf(orderId);
    const calls = fake.createCalls.filter((c) => c.key === p.idempotencyKey);
    expect(calls).toHaveLength(3);
    expect(new Set(calls.map((c) => c.body))).toEqual(new Set([p.requestBody]));
    expect(p.requestBody).toBe(`{"amount":${p.amountMnt},"description":"ORD-${orderId} Maison","callbackUrl":"https://shop.test/api/verify/qpay/callback?order=${orderId}"}`);
    expect([...fake.invoices.keys()].filter((k) => k === `inv-${p.idempotencyKey}`)).toHaveLength(1);
    expect(p.status).toBe("open");
    // Asking again does not create another invoice.
    expect(await m.checkout.ensureInvoice(orderId)).toEqual({ ok: true });
    expect(fake.createCalls.filter((c) => c.key === p.idempotencyKey)).toHaveLength(3);
  });

  it("6. expired hold / cancel restore stock; late payment re-reserves or becomes paid_needs_refund (2 emails)", async () => {
    const v = await newVariant(3);
    // Customer cancel restores stock.
    const c = await openOrder(v);
    expect(await stockOf(v)).toBe(2);
    expect(await m.checkout.cancelOwnOrder(c.user.id, c.orderId)).toBe(true);
    expect(await stockOf(v)).toBe(3);
    expect(await m.checkout.cancelOwnOrder(users[0], c.orderId)).toBe(false); // not someone else's

    // Hold expiry restores stock; a late payment with stock still available is accepted.
    const a = await openOrder(v);
    // DB clock, not the local one: a skewed dev machine would otherwise set a "past" time that is still future for Postgres.
    await m.db.update(m.s.orders).set({ holdExpiresAt: m.sql`now() - interval '1 minute'` }).where(m.eq(m.s.orders.id, a.orderId));
    expect(await m.checkout.releaseExpiredHolds(500)).toBeGreaterThanOrEqual(1);
    expect((await orderOf(a.orderId)).status).toBe("cancelled");
    expect(await stockOf(v)).toBe(3);
    pay(a.payment.invoiceId!);
    const late = await m.payments.refreshPayment(a.orderId, "poll");
    expect(late?.outcome).toBe("late_paid");
    expect((await orderOf(a.orderId)).status).toBe("paid");
    expect(await stockOf(v)).toBe(2);

    // Late payment when the stock is gone: paid_needs_refund, customer + admin notified, order stays cancelled.
    const b = await openOrder(v);
    await m.db.update(m.s.orders).set({ holdExpiresAt: m.sql`now() - interval '1 minute'` }).where(m.eq(m.s.orders.id, b.orderId));
    await m.checkout.releaseExpiredHolds(500);
    await m.db.update(m.s.productVariants).set({ stock: 0 }).where(m.eq(m.s.productVariants.id, v));
    pay(b.payment.invoiceId!);
    const path = callbackPath(b.orderId, fake.invoices.get(b.payment.invoiceId!)!);
    const r = await m.payments.handleQpayCallback(path, signed(path));
    expect(r.result?.outcome).toBe("needs_refund");
    await m.payments.afterPaid(r.result!);
    expect((await paymentOf(b.orderId)).status).toBe("paid_needs_refund");
    expect((await orderOf(b.orderId)).status).toBe("cancelled");
    expect(await stockOf(v)).toBe(0);
    expect(fake.emails.filter((e) => e.idempotencyKey === `needs-refund-${b.orderId}` && e.to === b.user.email)).toHaveLength(1);
    expect(fake.alerts.filter((x) => x.kind === `paid_needs_refund:${b.orderId}`)).toHaveLength(1);
    expect(fake.receiptCalls.filter((x) => x.key === `ebarimt-${b.orderId}-1`)).toHaveLength(0); // no receipt for an unfulfilled sale
  });

  it("7. Verify.MN down (503) or out of balance (402): order cancelled, stock back, clear message, admin alerted", async () => {
    const v = await newVariant(2);
    const user = await newUser();
    const { orderId } = await m.checkout.createOrder(user, await cartWith(user.id, v), details);
    expect(await stockOf(v)).toBe(1);
    fake.createFail.push(...[1, 2, 3].map(() => new m.verify.VerifyError(503, "UNAVAILABLE", "down")));
    const res = await m.checkout.ensureInvoice(orderId, { backoffMs: [0] });
    expect(res.ok).toBe(false);
    expect(!res.ok && res.message).toMatch(/Төлбөрийн систем түр ажиллахгүй/);
    expect((await orderOf(orderId)).status).toBe("cancelled");
    expect((await paymentOf(orderId)).status).toBe("create_failed");
    expect(await stockOf(v)).toBe(2);
    expect(fake.alerts.some((a) => a.kind === "verify:UNAVAILABLE")).toBe(true);

    // 402 is not retried (an admin must top up) and is alerted the same way.
    const user2 = await newUser();
    const second = await m.checkout.createOrder(user2, await cartWith(user2.id, v), details);
    fake.createFail.push(new m.verify.VerifyError(402, "INSUFFICIENT_BALANCE", "balance"));
    expect((await m.checkout.ensureInvoice(second.orderId, { backoffMs: [0] })).ok).toBe(false);
    const p2 = await paymentOf(second.orderId);
    expect(fake.createCalls.filter((c) => c.key === p2.idempotencyKey)).toHaveLength(1);
    expect(fake.alerts.some((a) => a.kind === "verify:INSUFFICIENT_BALANCE")).toBe(true);
    expect(await stockOf(v)).toBe(2);
  });

  it("8. eBarimt RESULT_UNKNOWN is retried with the same key and body (refund part: phase 6)", async () => {
    const v = await newVariant(5);
    const { orderId, payment } = await openOrder(v);
    pay(payment.invoiceId!);
    fake.receiptFail.push(new m.verify.VerifyError(424, "RESULT_UNKNOWN", "unknown"));
    const r = await m.payments.refreshPayment(orderId, "poll");
    await m.payments.afterPaid(r!);
    let [rec] = await m.db.select().from(m.s.ebarimtReceipts).where(m.eq(m.s.ebarimtReceipts.orderId, orderId));
    expect(rec.status).toBe("unknown");

    // Too soon: the claim window keeps two workers from posting at once.
    expect(await m.payments.processReceipt(rec.id)).toBe("skipped");
    await m.db.update(m.s.ebarimtReceipts).set({ updatedAt: new Date(Date.now() - 3 * 60_000) }).where(m.eq(m.s.ebarimtReceipts.id, rec.id));
    expect(await m.payments.processReceipt(rec.id)).toBe("issued");
    [rec] = await m.db.select().from(m.s.ebarimtReceipts).where(m.eq(m.s.ebarimtReceipts.orderId, orderId));
    expect(rec.status).toBe("issued");

    const calls = fake.receiptCalls.filter((c) => c.key === `ebarimt-${orderId}-1`);
    expect(calls).toHaveLength(2);
    expect(calls[0].body).toBe(calls[1].body);
    const body = JSON.parse(calls[0].body);
    expect(body.paymentCode).toBe("BANK_TRANSFER_QPAY");
    expect(body.items.reduce((n: number, i: { qty: number; unitPrice: number }) => n + i.qty * i.unitPrice, 0)).toBe(body.amount);
  });

  it("9. order state machine: invalid transitions are 409, admin can never set paid", async () => {
    const v = await newVariant(5);
    const { orderId } = await openOrder(v);
    const T = m.status.TransitionError;
    await expect(m.status.transitionOrder(orderId, "shipped", "Админ")).rejects.toBeInstanceOf(T);
    await expect(m.status.transitionOrder(orderId, "paid", "Админ")).rejects.toBeInstanceOf(T);
    await expect(m.status.transitionOrder(orderId, "refunded", "Админ")).rejects.toBeInstanceOf(T);
    expect((await orderOf(orderId)).status).toBe("pending");

    const before = await stockOf(v);
    await m.status.transitionOrder(orderId, "cancelled", "Админ");
    expect((await orderOf(orderId)).status).toBe("cancelled");
    expect(await stockOf(v)).toBe(before + 1); // admin cancel restores stock (repo bug fixed)

    const paid = await openOrder(v);
    pay(paid.payment.invoiceId!);
    await m.payments.refreshPayment(paid.orderId, "poll");
    await m.status.transitionOrder(paid.orderId, "processing", "Админ");
    await expect(m.status.transitionOrder(paid.orderId, "paid", "Админ")).rejects.toBeInstanceOf(T);
    await expect(m.status.transitionOrder(paid.orderId, "delivered", "Админ")).rejects.toBeInstanceOf(T);
    await m.status.transitionOrder(paid.orderId, "shipped", "Админ");
    await m.status.transitionOrder(paid.orderId, "delivered", "Админ");
    expect((await orderOf(paid.orderId)).status).toBe("delivered");
    await expect(m.status.transitionOrder(paid.orderId, "cancelled", "Админ")).rejects.toBeInstanceOf(T);
  });
});
