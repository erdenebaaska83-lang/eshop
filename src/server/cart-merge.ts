import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import * as s from "@/db/schema";
import { MAX_LINE_QTY } from "@/lib/catalog";

/**
 * A guest cart meets a signed-in user (first cart read after sign-in), so no auth hook is needed:
 *  - the user has no cart yet: the guest cart simply becomes theirs;
 *  - the user already has one: guest lines move into it in ONE statement (DELETE … RETURNING feeding an upsert),
 *    so two concurrent merges can't double-count, and each line is capped at MAX_LINE_QTY (the CHECK allows 1..99).
 * Only an unowned cart is ever touched through the guest id. Returns the user's cart id (or null if none exists).
 */
export async function claimGuestCart(exec: Db | Tx, guestId: string, userId: string): Promise<string | null> {
  const mineOf = async () => (await exec.select({ id: s.carts.id }).from(s.carts).where(eq(s.carts.userId, userId)))[0]?.id ?? null;
  const mine = await mineOf();

  if (!mine) {
    // If a concurrent request (a second render, a prefetch) claimed it first, this matches nothing: read back theirs.
    const [claimed] = await exec
      .update(s.carts)
      .set({ userId, updatedAt: new Date() })
      .where(and(eq(s.carts.id, guestId), isNull(s.carts.userId)))
      .returning({ id: s.carts.id });
    return claimed?.id ?? (await mineOf());
  }

  await exec.execute(sql`
    with moved as (
      delete from cart_items
      where cart_id = (select id from carts where id = ${guestId} and user_id is null)
      returning variant_id, qty
    )
    insert into cart_items (cart_id, variant_id, qty)
    select ${mine}, variant_id, least(qty, ${MAX_LINE_QTY}) from moved
    on conflict (cart_id, variant_id) do update set qty = least(cart_items.qty + excluded.qty, ${MAX_LINE_QTY})`);
  await exec.delete(s.carts).where(and(eq(s.carts.id, guestId), isNull(s.carts.userId)));
  await exec.update(s.carts).set({ updatedAt: new Date() }).where(eq(s.carts.id, mine));
  return mine;
}
