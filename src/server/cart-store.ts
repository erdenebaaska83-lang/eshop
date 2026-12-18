import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { claimGuestCart } from "@/server/cart-merge";

// Guest carts live behind an httpOnly cart_id cookie; a signed-in user's cart is found by user id. The first read
// after sign-in claims or merges the guest cart (claimGuestCart), so no auth hook is needed.

const COOKIE = "cart_id";
const uuid = z.uuid();

/** The current visitor's cart id; `create` makes one when missing (writes a cookie for guests: actions only). */
export async function findCart(create: boolean): Promise<string | null> {
  const [user, jar] = await Promise.all([getUser(), cookies()]);
  const cookieId = jar.get(COOKIE)?.value;
  // Only an unowned cart may be reached through the cookie.
  const guest = uuid.safeParse(cookieId).success
    ? (await db.select({ id: s.carts.id }).from(s.carts).where(and(eq(s.carts.id, cookieId!), isNull(s.carts.userId))))[0]?.id
    : undefined;

  if (!user) {
    if (guest || !create) return guest ?? null;
    const [cart] = await db.insert(s.carts).values({}).returning({ id: s.carts.id });
    jar.set(COOKIE, cart.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return cart.id;
  }

  let mine = guest
    ? await claimGuestCart(db, guest, user.id)
    : ((await db.select({ id: s.carts.id }).from(s.carts).where(eq(s.carts.userId, user.id)))[0]?.id ?? null);
  if (cookieId) {
    try {
      jar.delete(COOKIE);
    } catch {
      // Rendering can't write cookies; the stale id points at a claimed/deleted cart and is ignored until an action clears it.
    }
  }
  if (!mine && create) {
    mine = (
      await db
        .insert(s.carts)
        .values({ userId: user.id })
        .onConflictDoUpdate({ target: s.carts.userId, set: { updatedAt: new Date() } })
        .returning({ id: s.carts.id })
    )[0].id;
  }
  return mine;
}
