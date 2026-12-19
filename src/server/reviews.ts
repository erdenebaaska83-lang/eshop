import "server-only";
import { and, eq, exists, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";

// Verified purchases only. The rule lives here (not in the UI) so a crafted request can't get around it:
// the shopper needs one of their own orders that contains the product AND was delivered (a `delivered` event).
// A later partial refund keeps the right to review; a fully refunded order loses it.

export const ReviewInput = z.object({
  productId: z.number().int().positive(),
  rating: z.number().int().min(1, "Үнэлгээ сонгоно уу.").max(5),
  title: z.string().trim().min(1, "Гарчиг бичнэ үү.").max(120, "Гарчиг 120 тэмдэгтээс ихгүй байна."),
  body: z.string().trim().min(1, "Сэтгэгдлээ бичнэ үү.").max(4000, "Сэтгэгдэл 4000 тэмдэгтээс ихгүй байна."),
});
export type ReviewInput = z.infer<typeof ReviewInput>;

export class ReviewError extends Error {}

/** Products this user may review: from their delivered (and not fully refunded) orders. */
export function reviewableProductIds(userId: string, productIds?: number[]) {
  return db
    .selectDistinct({ productId: s.orderItems.productId })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(
      and(
        eq(s.orders.userId, userId),
        ne(s.orders.status, "refunded"),
        productIds ? inArray(s.orderItems.productId, productIds) : undefined,
        exists(
          db
            .select({ one: sql`1` })
            .from(s.orderEvents)
            .where(and(eq(s.orderEvents.orderId, s.orders.id), eq(s.orderEvents.status, "delivered"))),
        ),
      ),
    )
    .then((rows) => rows.flatMap((r) => (r.productId === null ? [] : [r.productId])));
}

/** "Бат-Эрдэнэ Дорж" → "Бат-Эрдэнэ Д." (what the product page shows). */
export function shortName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  if (!first) return "Худалдан авагч";
  return rest.length ? `${first} ${[...rest.at(-1)!][0].toUpperCase()}.` : first;
}

/** Recomputes the cached product rating from its reviews (seeded ones included). */
export async function refreshRatings(productIds: number[]) {
  if (!productIds.length) return;
  await db.execute(sql`update products p set
      rating_avg = coalesce((select round(avg(r.rating)::numeric, 1)::real from reviews r where r.product_id = p.id), 0),
      rating_count = (select count(*)::int from reviews r where r.product_id = p.id)
    where p.id = any(${`{${productIds.join(",")}}`}::int[])`);
}

/** Creates or (on a second post) replaces the user's review of one product. Throws ReviewError with a Mongolian message. */
export async function saveReview(user: { id: string; name: string }, input: unknown) {
  const parsed = ReviewInput.safeParse(input);
  if (!parsed.success) throw new ReviewError(parsed.error.issues[0]?.message ?? "Мэдээллээ шалгана уу.");
  const { productId, rating, title, body } = parsed.data;

  const allowed = await reviewableProductIds(user.id, [productId]);
  if (!allowed.includes(productId)) throw new ReviewError("Зөвхөн танд хүргэгдсэн захиалгын бараанд сэтгэгдэл бичих боломжтой.");

  // One review per user per product is a DB constraint; re-posting edits it.
  await db
    .insert(s.reviews)
    .values({ productId, userId: user.id, authorName: shortName(user.name), rating, title, body })
    .onConflictDoUpdate({ target: [s.reviews.userId, s.reviews.productId], set: { rating, title, body, createdAt: new Date() } });
  await refreshRatings([productId]);
  return { productId };
}

/** The user's own reviews for the given products, keyed by product id (prefills the edit dialog). */
export async function myReviews(userId: string, productIds: number[]) {
  if (!productIds.length) return {};
  const rows = await db
    .select({ productId: s.reviews.productId, rating: s.reviews.rating, title: s.reviews.title, body: s.reviews.body })
    .from(s.reviews)
    .where(and(eq(s.reviews.userId, userId), inArray(s.reviews.productId, productIds)));
  return Object.fromEntries(rows.map((r) => [r.productId, { rating: r.rating, title: r.title, body: r.body }]));
}
