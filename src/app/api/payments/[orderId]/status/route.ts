import { after, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { releaseOrder } from "@/server/checkout";
import { rateLimit } from "@/server/ops";
import { parseOrderId } from "@/server/orders";
import { afterPaid, refreshPayment } from "@/server/payments";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Pay-page poll (every 3 s). Owner only, rate-limited; the Verify.MN GET itself is throttled in refreshPayment. */
export async function GET(_request: NextRequest, { params }: RouteContext<"/api/payments/[orderId]/status">) {
  const user = await getUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  const orderId = parseOrderId((await params).orderId);
  if (orderId === null) return json({ error: "not_found" }, 404);
  if (!(await rateLimit(`status:${user.id}`, 60, 60))) return json({ error: "rate_limited" }, 429);

  const own = async () =>
    (
      await db
        .select({ status: s.orders.status, holdExpiresAt: s.orders.holdExpiresAt })
        .from(s.orders)
        .where(and(eq(s.orders.id, orderId), eq(s.orders.userId, user.id)))
    )[0];
  let order = await own();
  if (!order) return json({ error: "not_found" }, 404);

  try {
    const r = await refreshPayment(orderId, "poll");
    if (r && r.outcome !== "not_paid") {
      if (r.outcome === "late_paid") revalidateTag("products", { expire: 0 });
      after(() => afterPaid(r));
    }
  } catch (err) {
    console.error("[payment-status] check failed:", err instanceof Error ? err.message : err);
  }
  order = (await own())!;
  // Lazy hold release (the cron does the same every 5 minutes).
  if (order.status === "pending" && order.holdExpiresAt && order.holdExpiresAt.getTime() < Date.now()) {
    if (await releaseOrder(orderId, "Төлбөрийн хугацаа дууссан", "Систем")) revalidateTag("products", { expire: 0 });
    order = (await own())!;
  }
  const [payment] = await db
    .select({ status: s.payments.status })
    .from(s.payments)
    .where(eq(s.payments.orderId, orderId))
    .orderBy(desc(s.payments.id))
    .limit(1);
  return json({ orderStatus: order.status, paymentStatus: payment?.status ?? null, holdExpiresAt: order.holdExpiresAt?.toISOString() ?? null });
}
