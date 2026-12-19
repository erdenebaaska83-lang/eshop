import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { OrderStatus } from "@/db/schema";

// Phase 7: reviews only for delivered purchases (plan §5 row 7), one per user per product, rating cache kept right;
// account deletion removes personal data but keeps orders for the books. Postgres is real; fixtures are removed.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

async function load() {
  const { db } = await import("@/db");
  const s = await import("@/db/schema");
  const drizzle = await import("drizzle-orm");
  const reviews = await import("@/server/reviews");
  const account = await import("@/server/account");
  return { db, s, ...drizzle, reviews, account };
}
let m: Awaited<ReturnType<typeof load>>;
const run = randomUUID().slice(0, 8);
const users: string[] = [];
let categoryId: number;
let productId: number;
let variantId: number;

async function newUser(name = "Бат-Эрдэнэ Дорж") {
  const email = `review-test-${randomUUID()}@example.com`;
  const res = await m.db.execute<{ id: string }>(m.sql`insert into neon_auth."user" (name, email, "emailVerified") values (${name}, ${email}, false) returning id`);
  users.push(res.rows[0].id);
  return { id: res.rows[0].id, name, email };
}

/** An order of one unit of the test product that went through `path` (events) and ends in the last status. */
async function order(userId: string, path: OrderStatus[], extra: { holdExpiresAt?: Date } = {}) {
  const [o] = await m.db
    .insert(m.s.orders)
    .values({ userId, email: "x@example.com", status: path.at(-1)!, subtotalMnt: 100_000, shippingMnt: 5_000, totalMnt: 105_000, ...extra })
    .returning({ id: m.s.orders.id });
  await m.db.insert(m.s.orderItems).values({ orderId: o.id, productId, variantId, name: "Тест", sku: `RV-${run}`, imageUrl: "/x.svg", unitPriceMnt: 100_000, qty: 1 });
  for (const status of path) await m.db.insert(m.s.orderEvents).values({ orderId: o.id, status });
  return o.id;
}
const review = (rating = 5) => ({ productId, rating, title: "Гоё", body: "Чанартай бараа." });
const productRow = async () => (await m.db.select().from(m.s.products).where(m.eq(m.s.products.id, productId)))[0];

describe.skipIf(!url)("reviews + account deletion (phase 7)", { timeout: 60_000 }, () => {
  beforeAll(async () => {
    m = await load();
    const [c] = await m.db.insert(m.s.categories).values({ slug: `rvtest-${run}`, name: "Тест", imageUrl: "/x.svg", position: 999 }).returning({ id: m.s.categories.id });
    categoryId = c.id;
    const [p] = await m.db.insert(m.s.products).values({ slug: `rvtest-${run}`, name: `Сэтгэгдэл тест ${run}`, categoryId, status: "active" }).returning({ id: m.s.products.id });
    productId = p.id;
    const [v] = await m.db
      .insert(m.s.productVariants)
      .values({ productId, sku: `RV-${run}`, priceMnt: 100_000, stock: 5, lowStockThreshold: 0 })
      .returning({ id: m.s.productVariants.id });
    variantId = v.id;
  });

  afterAll(async () => {
    if (!m) return;
    const { db, sql } = m;
    const ids = `{${users.join(",")}}`;
    await db.execute(sql`delete from orders where user_id = any(${ids}::uuid[]) or id in (select order_id from order_items where product_id = ${productId ?? 0})`);
    await db.execute(sql`delete from neon_auth."user" where id = any(${ids}::uuid[])`);
    if (productId) await db.execute(sql`delete from products where id = ${productId}`);
    if (categoryId) await db.execute(sql`delete from categories where id = ${categoryId}`);
  });

  it("rejects a review when the order was paid, shipped or cancelled but never delivered", async () => {
    const u = await newUser();
    await order(u.id, ["pending", "paid"]);
    await order(u.id, ["pending", "paid", "processing", "shipped"]);
    await order(u.id, ["pending", "cancelled"]);
    await expect(m.reviews.saveReview(u, review())).rejects.toBeInstanceOf(m.reviews.ReviewError);
    const rows = await m.db.select().from(m.s.reviews).where(m.eq(m.s.reviews.userId, u.id));
    expect(rows).toHaveLength(0);
  });

  it("rejects someone else's delivered order and a fully refunded one", async () => {
    const buyer = await newUser();
    const other = await newUser();
    await order(buyer.id, ["pending", "paid", "processing", "shipped", "delivered"]);
    await expect(m.reviews.saveReview(other, review())).rejects.toBeInstanceOf(m.reviews.ReviewError);
    const returner = await newUser();
    await order(returner.id, ["pending", "paid", "processing", "shipped", "delivered", "refunded"]);
    await expect(m.reviews.saveReview(returner, review())).rejects.toBeInstanceOf(m.reviews.ReviewError);
  });

  it("rejects invalid input before touching the database", async () => {
    const u = await newUser();
    await expect(m.reviews.saveReview(u, { ...review(), rating: 6 })).rejects.toBeInstanceOf(m.reviews.ReviewError);
    await expect(m.reviews.saveReview(u, { ...review(), title: "   " })).rejects.toThrow("Гарчиг");
  });

  it("accepts a delivered purchase, keeps one review per product and updates the rating", async () => {
    const u = await newUser();
    await order(u.id, ["pending", "paid", "processing", "shipped", "delivered"]);
    await m.reviews.saveReview(u, review(4));
    await m.reviews.saveReview(u, review(2)); // second post edits it
    const rows = await m.db.select().from(m.s.reviews).where(m.eq(m.s.reviews.userId, u.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ rating: 2, authorName: "Бат-Эрдэнэ Д." });
    const p = await productRow();
    expect(p.ratingCount).toBe(1);
    expect(p.ratingAvg).toBe(2);
  });

  it("a partial refund after delivery keeps the right to review", async () => {
    const u = await newUser("Сараа");
    await order(u.id, ["pending", "paid", "processing", "shipped", "delivered", "partially_refunded"]);
    await m.reviews.saveReview(u, review(5));
    const [r] = await m.db.select().from(m.s.reviews).where(m.eq(m.s.reviews.userId, u.id));
    expect(r.authorName).toBe("Сараа");
  });

  it("account deletion removes reviews, cancels unpaid orders and keeps paid orders unlinked", async () => {
    const u = await newUser();
    const delivered = await order(u.id, ["pending", "paid", "processing", "shipped", "delivered"]);
    await m.reviews.saveReview(u, review(1));
    await m.db.update(m.s.productVariants).set({ stock: m.sql`${m.s.productVariants.stock} - 1` }).where(m.eq(m.s.productVariants.id, variantId));
    const pending = await order(u.id, ["pending"], { holdExpiresAt: new Date(Date.now() + 600_000) });
    const stockBefore = (await m.db.select().from(m.s.productVariants).where(m.eq(m.s.productVariants.id, variantId)))[0].stock;
    const countBefore = (await productRow()).ratingCount;

    const res = await m.account.deleteUserData(u.id);
    expect(res).toEqual({ reviewsRemoved: 1, ordersCancelled: 1 });

    expect(await m.db.select().from(m.s.reviews).where(m.eq(m.s.reviews.userId, u.id))).toHaveLength(0);
    expect((await productRow()).ratingCount).toBe(countBefore - 1);
    const kept = await m.db.select().from(m.s.orders).where(m.inArray(m.s.orders.id, [delivered, pending]));
    expect(kept.map((o) => [o.id, o.userId, o.status]).sort()).toEqual(
      [
        [delivered, null, "delivered"],
        [pending, null, "cancelled"],
      ].sort(),
    );
    const stockAfter = (await m.db.select().from(m.s.productVariants).where(m.eq(m.s.productVariants.id, variantId)))[0].stock;
    expect(stockAfter).toBe(stockBefore + 1);
    const authRow = await m.db.execute(m.sql`select 1 from neon_auth."user" where id = ${u.id}`);
    expect(authRow.rows).toHaveLength(0);
  });
});
