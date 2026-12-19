import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { releaseOrder } from "@/server/checkout";
import { refreshRatings } from "@/server/reviews";

/**
 * Deletes a shopper's account and personal data, as the privacy policy promises.
 *
 * Neon Auth has no self-serve delete endpoint, so the auth row is removed directly. That is a row delete, not DDL;
 * the neon_auth schema itself is never touched by our migrations. Postgres foreign keys do the rest:
 *   - sessions, linked accounts, cart, wishlist and reviews cascade away;
 *   - orders are kept for the accounting/tax record (user_id → NULL), with the email and address used on them.
 * Unpaid orders are cancelled first so their held stock returns at once (a late QPay payment is still handled
 * by markPaid as for any cancelled order). Product ratings are recomputed without the deleted reviews.
 */
export async function deleteUserData(userId: string) {
  const pending = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.userId, userId), eq(s.orders.status, "pending")));
  for (const o of pending) await releaseOrder(o.id, "Хэрэглэгч бүртгэлээ устгасан", "Худалдан авагч");

  const reviewed = await db.select({ productId: s.reviews.productId }).from(s.reviews).where(eq(s.reviews.userId, userId));
  await db.execute(sql`delete from neon_auth."user" where id = ${userId}`);
  await refreshRatings(reviewed.map((r) => r.productId));
  return { reviewsRemoved: reviewed.length, ordersCancelled: pending.length };
}
