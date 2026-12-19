import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { OrderStatus } from "@/db/schema";
import { sendEmail, type SendResult } from "@/lib/email";
import { cancelReceipt, VerifyError } from "@/lib/verifymn";
import { formatPrice, orderNumber } from "@/lib/utils";
import { orderWithItems, processReceipt } from "@/server/payments";
import { alertAdmin } from "@/server/ops";

// Refunds (plan §4.4). QPay / Verify.MN have no refund API: the money goes back by the merchant's own bank transfer,
// and this only RECORDS it (amount, bank transaction reference, reason, restock). Then the eBarimt receipt is
// returned and, for a partial refund, re-issued for the amount kept (§4.3), and the customer is emailed.

/** Orders whose stock was taken and money received; a refund moves them to (partially_)refunded. */
export const REFUNDABLE: readonly OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded"];

export class RefundError extends Error {}

export type RefundInput = {
  orderId: number;
  amountMnt: number;
  bankReference: string;
  reason: string;
  /** order_items.id -> how many units go back on the shelf. */
  restock: { itemId: number; qty: number }[];
  actor: string;
};

/**
 * Records one refund atomically. The order row is locked FOR UPDATE, so two admins refunding at once serialize and
 * the second sees the first's refundedMnt (the total can never exceed what was paid; the DB CHECK backs this up).
 * A cancelled order with a late payment (`paid_needs_refund`) can be refunded too: its status stays cancelled and
 * nothing is restocked (that stock was never taken back).
 */
export async function recordRefund(input: RefundInput) {
  const bankReference = input.bankReference.trim();
  const reason = input.reason.trim();
  if (!Number.isSafeInteger(input.amountMnt) || input.amountMnt <= 0) throw new RefundError("Буцаах дүн 0-ээс их бүхэл тоо байна.");
  if (!bankReference) throw new RefundError("Банкны гүйлгээний дугаарыг оруулна уу.");
  if (!reason) throw new RefundError("Шалтгааныг бичнэ үү.");

  try {
    return await db.transaction(async (tx) => {
      const [o] = await tx.select().from(s.orders).where(eq(s.orders.id, input.orderId)).for("update");
      if (!o) throw new RefundError("Захиалга олдсонгүй.");

      let lateRefund = false;
      if (!REFUNDABLE.includes(o.status)) {
        const [late] =
          o.status === "cancelled"
            ? await tx
                .select({ id: s.payments.id })
                .from(s.payments)
                .where(and(eq(s.payments.orderId, o.id), eq(s.payments.status, "paid_needs_refund")))
                .limit(1)
            : [];
        if (!late) throw new RefundError(`“${o.status}” төлөвтэй захиалгад буцаалт хийх боломжгүй.`);
        lateRefund = true;
      }

      const left = o.totalMnt - o.refundedMnt;
      if (input.amountMnt > left) throw new RefundError(`Зөвхөн ${formatPrice(left)} буцаах боломжтой.`);
      if (lateRefund && input.restock.some((r) => r.qty > 0)) throw new RefundError("Цуцлагдсан захиалгын барааг нөөцөд буцаах шаардлагагүй.");

      // Restock: never more than was bought minus what is already back (order_items CHECK backs this up too).
      for (const r of input.restock) {
        if (!Number.isSafeInteger(r.qty) || r.qty < 0) throw new RefundError("Нөөцөд буцаах тоо буруу байна.");
        if (r.qty === 0) continue;
        const [it] = await tx
          .update(s.orderItems)
          .set({ restockedQty: sql`${s.orderItems.restockedQty} + ${r.qty}` })
          .where(and(eq(s.orderItems.id, r.itemId), eq(s.orderItems.orderId, o.id), sql`${s.orderItems.restockedQty} + ${r.qty} <= ${s.orderItems.qty}`))
          .returning({ variantId: s.orderItems.variantId, name: s.orderItems.name });
        if (!it) throw new RefundError("Нөөцөд буцаах тоо худалдан авсан тооноос хэтэрч байна.");
        if (it.variantId) {
          await tx.update(s.productVariants).set({ stock: sql`${s.productVariants.stock} + ${r.qty}` }).where(eq(s.productVariants.id, it.variantId));
        }
      }

      const [refund] = await tx
        .insert(s.refunds)
        .values({ orderId: o.id, amountMnt: input.amountMnt, reason, bankReference, createdBy: input.actor })
        .returning();
      const refundedMnt = o.refundedMnt + input.amountMnt;
      const status: OrderStatus = lateRefund ? o.status : refundedMnt === o.totalMnt ? "refunded" : "partially_refunded";
      await tx.update(s.orders).set({ refundedMnt, status, updatedAt: new Date() }).where(eq(s.orders.id, o.id));
      await tx.insert(s.orderEvents).values({
        orderId: o.id,
        status,
        actor: input.actor,
        note: `${formatPrice(input.amountMnt)} буцаалт бүртгэв (банкны гүйлгээ ${bankReference}). ${reason}`,
      });
      return { refundId: refund.id, orderId: o.id, status, refundedMnt, restocked: input.restock.some((r) => r.qty > 0), lateRefund };
    });
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string } };
    if ((e.code ?? e.cause?.code) === "23505") throw new RefundError("Энэ банкны гүйлгээний дугаар өмнө нь бүртгэгдсэн байна.");
    throw err;
  }
}

/** Tells the customer the refund was sent. Logged on the order only once Resend accepted the message. */
export async function sendRefundEmail(refundId: number): Promise<SendResult> {
  const [r] = await db.select().from(s.refunds).where(eq(s.refunds.id, refundId));
  const [o] = r ? await db.select().from(s.orders).where(eq(s.orders.id, r.orderId)) : [];
  if (!r || !o) return { sent: false, reason: "failed", error: "not found" };
  const res = await sendEmail({
    to: o.email,
    subject: `${orderNumber(o.id)}: ${formatPrice(r.amountMnt)} буцаан шилжүүллээ`,
    text: [
      `Сайн байна уу,`,
      ``,
      `${orderNumber(o.id)} захиалгын ${formatPrice(r.amountMnt)}-ийг таны данс руу буцаан шилжүүллээ.`,
      `Банкны гүйлгээний дугаар: ${r.bankReference}`,
      ``,
      `Асуух зүйл байвал энэ имэйлд хариу бичээрэй.`,
    ].join("\n"),
    idempotencyKey: `refund-${r.id}`,
  });
  if (res.sent) await db.insert(s.orderEvents).values({ orderId: o.id, status: o.status, actor: "Систем", note: `Буцаалтын имэйл илгээв (${o.email})` });
  return res;
}

export type ReceiptAdjustment =
  | { ok: true; action: "none" | "returned" | "reissued"; message: string }
  | { ok: false; message: string };

/**
 * Brings the order's eBarimt in line with what the customer kept (total − refunded): returns the issued receipt
 * (DELETE /ebarimt/receipts/{ddtd}) and, if anything is left, issues the next seq for that amount. Safe to run again:
 * 409 ALREADY_RETURNED counts as returned, the next seq is inserted with ON CONFLICT DO NOTHING, and processReceipt
 * claims the row before posting. A failed (not retryable) receipt is re-issued as the next seq.
 */
export async function adjustReceipt(orderId: number): Promise<ReceiptAdjustment> {
  const o = await orderWithItems(orderId);
  if (!o) return { ok: false, message: "Захиалга олдсонгүй." };
  if (!REFUNDABLE.includes(o.status) && o.status !== "refunded") return { ok: true, action: "none", message: "Энэ захиалгад и-баримт олгогдохгүй." };
  const target = o.totalMnt - o.refundedMnt;
  const [latest] = await db.select().from(s.ebarimtReceipts).where(eq(s.ebarimtReceipts.orderId, orderId)).orderBy(desc(s.ebarimtReceipts.seq)).limit(1);
  if (!latest) return { ok: false, message: "И-баримт хараахан үүсээгүй байна (төлбөрийн дараа автоматаар олгогдоно)." };

  if (latest.status === "pending" || latest.status === "unknown") {
    return { ok: false, message: "И-баримт олгогдож дуусаагүй байна. Олгогдсоны дараа дахин дарна уу." };
  }

  let returned = false;
  if (latest.status === "issued") {
    if (latest.amountMnt === target) return { ok: true, action: "none", message: "И-баримт аль хэдийн зөв дүнтэй байна." };
    try {
      await cancelReceipt(latest.ddtd!);
    } catch (err) {
      const e = err instanceof VerifyError ? err : new VerifyError(0, "UNKNOWN", String(err));
      if (e.code !== "ALREADY_RETURNED") {
        const error = `${e.code} (${e.status}): ${e.message}`.slice(0, 500);
        await db.update(s.ebarimtReceipts).set({ error, updatedAt: new Date() }).where(eq(s.ebarimtReceipts.id, latest.id));
        if (e.needsAdmin) await alertAdmin(`ebarimt:${e.code}`, `${orderNumber(orderId)}: и-баримт цуцалж чадсангүй. ${error}`, { orderId });
        return { ok: false, message: `И-баримт цуцалж чадсангүй: ${error}` };
      }
    }
    await db
      .update(s.ebarimtReceipts)
      .set({ status: "returned", returnedAt: new Date(), error: null, updatedAt: new Date() })
      .where(and(eq(s.ebarimtReceipts.id, latest.id), eq(s.ebarimtReceipts.status, "issued")));
    returned = true;
  }

  if (target <= 0) {
    return returned ? { ok: true, action: "returned", message: "И-баримтыг буцаалаа (бүтэн буцаалт)." } : { ok: true, action: "none", message: "Буцаах и-баримт алга." };
  }

  const seq = latest.seq + 1;
  await db
    .insert(s.ebarimtReceipts)
    .values({ orderId, seq, idempotencyKey: `ebarimt-${orderId}-${seq}`, status: "pending", amountMnt: target })
    .onConflictDoNothing();
  const [next] = await db.select().from(s.ebarimtReceipts).where(and(eq(s.ebarimtReceipts.orderId, orderId), eq(s.ebarimtReceipts.seq, seq)));
  const result = await processReceipt(next.id, o);
  if (result === "issued") {
    return { ok: true, action: "reissued", message: `${returned ? "Хуучин и-баримтыг буцааж, " : ""}${formatPrice(target)}-ийн шинэ и-баримт олголоо.` };
  }
  return { ok: false, message: `Шинэ и-баримт олгогдсонгүй (${result}). Cron дахин оролдоно; алдааг захиалгын хуудаснаас харна уу.` };
}
