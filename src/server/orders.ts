import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireUser } from "@/lib/auth/server";

/** Parses "1042" or "ORD-1042"; anything else is not an order id. */
export function parseOrderId(raw: string): number | null {
  const m = /^(?:ORD-)?(\d{1,9})$/i.exec(raw.trim());
  return m ? Number(m[1]) : null;
}

/**
 * The signed-in shopper's own order, or undefined. Ownership is part of the WHERE clause, so another
 * customer's id (or a guest/seed order with user_id NULL) is indistinguishable from a missing one.
 */
export async function getMyOrder(rawId: string) {
  const id = parseOrderId(rawId);
  const user = await requireUser(`/account/orders/${encodeURIComponent(rawId)}`);
  if (id === null) return undefined;
  const [order] = await db.select().from(s.orders).where(and(eq(s.orders.id, id), eq(s.orders.userId, user.id)));
  if (!order) return undefined;
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, id));
  return { ...order, items };
}
