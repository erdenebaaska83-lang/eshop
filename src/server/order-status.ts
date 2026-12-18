import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { OrderStatus } from "@/db/schema";
import { releaseOrderTx } from "@/server/checkout";

// Admin order state machine (fixes the repo, where an admin could set any status — even "paid" without a payment).
//  - `paid` is set ONLY by markPaid (server-side Verify.MN confirmation);
//  - `refunded` / `partially_refunded` ONLY by the refund flow;
//  - everything else must follow ALLOWED. Cancelling a pending order puts its stock back.

export const ALLOWED: Readonly<Partial<Record<OrderStatus, readonly OrderStatus[]>>> = {
  pending: ["cancelled"],
  paid: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
};

export class TransitionError extends Error {
  readonly status = 409;
}

export const canTransition = (from: OrderStatus, to: OrderStatus) => ALLOWED[from]?.includes(to) ?? false;

/** Admin status change. Throws TransitionError (HTTP 409) for anything outside ALLOWED or when the order moved meanwhile. */
export async function transitionOrder(orderId: number, to: OrderStatus, actor: string, note?: string) {
  return db.transaction(async (tx) => {
    const [o] = await tx.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, orderId)).for("update");
    if (!o) throw new TransitionError("Захиалга олдсонгүй");
    if (!canTransition(o.status, to)) throw new TransitionError(`“${o.status}” төлвөөс “${to}” руу шилжих боломжгүй`);
    if (to === "cancelled") {
      await releaseOrderTx(tx, orderId, note ?? "Админ цуцалсан", actor);
      return;
    }
    const [moved] = await tx
      .update(s.orders)
      .set({ status: to, updatedAt: new Date() })
      .where(and(eq(s.orders.id, orderId), eq(s.orders.status, o.status)))
      .returning({ id: s.orders.id });
    if (!moved) throw new TransitionError("Захиалгын төлөв өөрчлөгдсөн байна, дахин ачаална уу");
    await tx.insert(s.orderEvents).values({ orderId, status: to, actor, note });
  });
}
