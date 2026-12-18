import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

// Phase 4 criterion: a guest cart is merged into the user's cart on sign-in, each line capped at 99.
// Runs against Postgres inside a transaction that is ALWAYS rolled back, so nothing is left behind
// (the temporary neon_auth user row included). Uses DATABASE_URL_TEST when set, else DATABASE_URL.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

class Rollback extends Error {}

/** Runs `fn` in a transaction and rolls it back afterwards, whatever happens. */
async function inRollback(fn: (tx: import("@/db").Tx) => Promise<void>) {
  const { db } = await import("@/db");
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
  }
}

describe.skipIf(!url)("claimGuestCart (rolled-back DB transaction)", () => {
  async function setup(tx: import("@/db").Tx) {
    const { sql } = await import("drizzle-orm");
    const s = await import("@/db/schema");
    const user = (
      await tx.execute<{ id: string }>(
        sql`insert into neon_auth."user" (name, email, "emailVerified") values ('Cart test', ${`cart-test-${randomUUID()}@example.com`}, false) returning id`,
      )
    ).rows[0].id;
    const variants = (await tx.select({ id: s.productVariants.id }).from(s.productVariants).limit(3)).map((v) => v.id);
    if (variants.length < 3) throw new Error("Seed the catalog first: npm run db:seed -- --reset");
    const [guest] = await tx.insert(s.carts).values({}).returning({ id: s.carts.id });
    const items = async (cartId: string) =>
      Object.fromEntries(
        (await tx.select({ v: s.cartItems.variantId, qty: s.cartItems.qty }).from(s.cartItems).where(sql`${s.cartItems.cartId} = ${cartId}`)).map((r) => [r.v, r.qty]),
      );
    const cartOf = async (id: string) => (await tx.select().from(s.carts).where(sql`${s.carts.id} = ${id}`))[0];
    return { user, variants, guest: guest.id, items, cartOf, s, sql };
  }

  it("a user without a cart simply takes over the guest cart", async () => {
    const { claimGuestCart } = await import("@/server/cart-merge");
    await inRollback(async (tx) => {
      const { user, variants: [a, b], guest, items, cartOf, s } = await setup(tx);
      await tx.insert(s.cartItems).values([
        { cartId: guest, variantId: a, qty: 2 },
        { cartId: guest, variantId: b, qty: 1 },
      ]);

      const mine = await claimGuestCart(tx, guest, user);
      expect(mine).toBe(guest);
      expect((await cartOf(guest)).userId).toBe(user);
      expect(await items(guest)).toEqual({ [a]: 2, [b]: 1 });
    });
  });

  it("merges into the user's existing cart, sums quantities, caps at 99 and deletes the guest cart", async () => {
    const { claimGuestCart } = await import("@/server/cart-merge");
    await inRollback(async (tx) => {
      const { user, variants: [a, b, c], guest, items, cartOf, s } = await setup(tx);
      const [own] = await tx.insert(s.carts).values({ userId: user }).returning({ id: s.carts.id });
      await tx.insert(s.cartItems).values([
        { cartId: own.id, variantId: a, qty: 60 },
        { cartId: own.id, variantId: b, qty: 1 },
        { cartId: guest, variantId: a, qty: 50 }, // 60 + 50 -> capped at 99
        { cartId: guest, variantId: c, qty: 2 }, // only in the guest cart -> moved
      ]);

      expect(await claimGuestCart(tx, guest, user)).toBe(own.id);
      expect(await items(own.id)).toEqual({ [a]: 99, [b]: 1, [c]: 2 });
      expect(await cartOf(guest)).toBeUndefined();

      // A second merge (another request with the same stale cookie) finds nothing to add: no double counting.
      expect(await claimGuestCart(tx, guest, user)).toBe(own.id);
      expect(await items(own.id)).toEqual({ [a]: 99, [b]: 1, [c]: 2 });
    });
  });

  it("never touches a cart that already belongs to someone else", async () => {
    const { claimGuestCart } = await import("@/server/cart-merge");
    await inRollback(async (tx) => {
      const { user, variants: [a], items, s, sql } = await setup(tx);
      const other = (
        await tx.execute<{ id: string }>(
          sql`insert into neon_auth."user" (name, email, "emailVerified") values ('Other', ${`cart-test-${randomUUID()}@example.com`}, false) returning id`,
        )
      ).rows[0].id;
      const [theirs] = await tx.insert(s.carts).values({ userId: other }).returning({ id: s.carts.id });
      await tx.insert(s.cartItems).values({ cartId: theirs.id, variantId: a, qty: 3 });
      const [own] = await tx.insert(s.carts).values({ userId: user }).returning({ id: s.carts.id });

      // Someone's cart id used as a "guest" cookie: neither claimed (user has a cart) nor merged.
      expect(await claimGuestCart(tx, theirs.id, user)).toBe(own.id);
      expect(await items(theirs.id)).toEqual({ [a]: 3 });
      expect(await items(own.id)).toEqual({});
    });
  });

  it("a user with no cart cannot claim someone else's cart either", async () => {
    const { claimGuestCart } = await import("@/server/cart-merge");
    await inRollback(async (tx) => {
      const { user, s, sql, cartOf } = await setup(tx);
      const other = (
        await tx.execute<{ id: string }>(
          sql`insert into neon_auth."user" (name, email, "emailVerified") values ('Other', ${`cart-test-${randomUUID()}@example.com`}, false) returning id`,
        )
      ).rows[0].id;
      const [theirs] = await tx.insert(s.carts).values({ userId: other }).returning({ id: s.carts.id });

      expect(await claimGuestCart(tx, theirs.id, user)).toBeNull();
      expect((await cartOf(theirs.id)).userId).toBe(other);
    });
  });
});
