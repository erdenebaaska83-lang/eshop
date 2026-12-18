"use server";

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { MAX_LINE_QTY, type CartLine } from "@/lib/catalog";
import { findCart } from "@/server/cart-store";

// Every export here is a Server Action (a public endpoint): inputs are validated, and a cart is only ever reached
// through the caller's own session or their httpOnly cart_id cookie. Prices are never read from the client.

const lineSchema = z.object({
  slug: z.string().min(1).max(200),
  color: z.string().max(100).optional(),
  size: z.string().max(20).optional(),
  qty: z.number().int().min(1).max(MAX_LINE_QTY),
});

async function linesOf(cartId: string | null): Promise<CartLine[]> {
  if (!cartId) return [];
  const rows = await db
    .select({ slug: s.products.slug, color: s.productVariants.color, size: s.productVariants.size, qty: s.cartItems.qty })
    .from(s.cartItems)
    .innerJoin(s.productVariants, eq(s.productVariants.id, s.cartItems.variantId))
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(and(eq(s.cartItems.cartId, cartId), eq(s.products.status, "active")))
    .orderBy(asc(s.cartItems.createdAt));
  return rows.map((r) => ({ slug: r.slug, color: r.color ?? undefined, size: r.size ?? undefined, qty: r.qty }));
}

async function variantId(line: Omit<CartLine, "qty">) {
  const [v] = await db
    .select({ id: s.productVariants.id })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(
      and(
        eq(s.products.slug, line.slug),
        eq(s.products.status, "active"),
        line.color ? eq(s.productVariants.color, line.color) : isNull(s.productVariants.color),
        line.size ? eq(s.productVariants.size, line.size) : isNull(s.productVariants.size),
      ),
    );
  if (!v) throw new Error("Энэ сонголт одоо боломжгүй байна");
  return v.id;
}

export async function getCartLines() {
  return linesOf(await findCart(false));
}

export async function addToCart(input: CartLine) {
  const line = lineSchema.parse(input);
  const [cartId, vid] = await Promise.all([findCart(true), variantId(line)]);
  await db
    .insert(s.cartItems)
    .values({ cartId: cartId!, variantId: vid, qty: line.qty })
    .onConflictDoUpdate({ target: [s.cartItems.cartId, s.cartItems.variantId], set: { qty: sql`least(${s.cartItems.qty} + excluded.qty, ${MAX_LINE_QTY})` } });
  return linesOf(cartId);
}

/** qty 0 removes the line. */
export async function setCartQty(input: CartLine) {
  const line = lineSchema.extend({ qty: z.number().int().min(0).max(MAX_LINE_QTY) }).parse(input);
  const [cartId, vid] = await Promise.all([findCart(false), variantId(line)]);
  if (!cartId) return [];
  const where = and(eq(s.cartItems.cartId, cartId), eq(s.cartItems.variantId, vid));
  if (line.qty === 0) await db.delete(s.cartItems).where(where);
  else await db.update(s.cartItems).set({ qty: line.qty }).where(where);
  return linesOf(cartId);
}

export async function getWishlistSlugs() {
  const user = await getUser();
  if (!user) return [];
  const rows = await db
    .select({ slug: s.products.slug })
    .from(s.wishlistItems)
    .innerJoin(s.products, eq(s.products.id, s.wishlistItems.productId))
    .where(and(eq(s.wishlistItems.userId, user.id), eq(s.products.status, "active")))
    .orderBy(asc(s.wishlistItems.createdAt));
  return rows.map((r) => r.slug);
}

/** Returns the new saved state, or null when signed out (the wishlist requires an account). */
export async function toggleWishlist(slug: string): Promise<boolean | null> {
  const user = await getUser();
  if (!user) return null;
  const [product] = await db
    .select({ id: s.products.id })
    .from(s.products)
    .where(and(eq(s.products.slug, z.string().max(200).parse(slug)), eq(s.products.status, "active")));
  if (!product) throw new Error("Бараа олдсонгүй");
  const removed = await db
    .delete(s.wishlistItems)
    .where(and(eq(s.wishlistItems.userId, user.id), eq(s.wishlistItems.productId, product.id)))
    .returning();
  if (removed.length) return false;
  await db.insert(s.wishlistItems).values({ userId: user.id, productId: product.id }).onConflictDoNothing();
  return true;
}
