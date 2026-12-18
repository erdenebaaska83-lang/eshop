import "server-only";
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import * as s from "@/db/schema";
import type { PaymentEventSource } from "@/db/schema";
import { paymentEnv } from "@/lib/env";
import { sendEmail } from "@/lib/email";
import { createReceipt, getInvoice, redactSignature, verifyCallbackSignature, VerifyError, type Invoice } from "@/lib/verifymn";
import { formatPrice, orderNumber } from "@/lib/utils";
import { SHIPPING } from "@/lib/config";
import { releaseExpiredHolds } from "@/server/checkout";
import { alertAdmin } from "@/server/ops";

// Payment confirmation (plan §4.2 steps 4–8, §4.3). Success is decided ONLY here, from Verify.MN's own GET of the
// invoice — never from the browser or from the callback's query string. No Next.js request APIs: route handlers
// wrap these with after()/updateTag().

export type PaidOutcome = "paid" | "late_paid" | "needs_refund" | "mismatch" | "already" | "not_paid" | "unknown";
export type MarkPaidResult = {
  outcome: PaidOutcome;
  orderId?: number;
  lowStock?: { sku: string; name: string; stock: number }[];
};
const SETTLED = ["paid", "paid_needs_refund", "amount_mismatch"] as const;
class NoStock extends Error {}

/** Takes the order's stock again for a late payment on a cancelled order; all lines or none (savepoint). */
async function reReserve(tx: Tx, orderId: number) {
  try {
    await tx.transaction(async (sp) => {
      const items = await sp.select({ variantId: s.orderItems.variantId, qty: s.orderItems.qty }).from(s.orderItems).where(eq(s.orderItems.orderId, orderId));
      for (const it of items) {
        if (!it.variantId) throw new NoStock();
        const [held] = await sp
          .update(s.productVariants)
          .set({ stock: sql`${s.productVariants.stock} - ${it.qty}` })
          .where(and(eq(s.productVariants.id, it.variantId), sql`${s.productVariants.stock} >= ${it.qty}`))
          .returning({ id: s.productVariants.id });
        if (!held) throw new NoStock();
      }
    });
    return true;
  } catch (err) {
    if (err instanceof NoStock) return false;
    throw err;
  }
}

/**
 * The single place an order becomes paid (callback, poll and cron all call it). Idempotent: the payment row is locked
 * FOR UPDATE, so concurrent callers serialize and only the first one changes anything.
 *  - amount differs from the order total -> amount_mismatch (order NOT paid) + admin alert;
 *  - order pending -> paid;
 *  - order cancelled (hold expired / changed cart) -> re-reserve stock: paid, or paid_needs_refund if it's gone;
 *  - order already paid through another invoice -> paid_needs_refund (double payment).
 */
export async function markPaid(invoiceId: string, source: PaymentEventSource, inv: Invoice): Promise<MarkPaidResult> {
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(s.payments).where(eq(s.payments.invoiceId, invoiceId)).for("update");
    if (!p) return { outcome: "unknown" };
    if ((SETTLED as readonly string[]).includes(p.status)) return { outcome: "already", orderId: p.orderId };
    if (inv.status !== "PAID") return { outcome: "not_paid", orderId: p.orderId };

    const [o] = await tx.select().from(s.orders).where(eq(s.orders.id, p.orderId)).for("update");
    const now = new Date();
    const paidAt = inv.paidAt ? new Date(inv.paidAt) : now;

    if (inv.amount !== p.amountMnt || p.amountMnt !== o.totalMnt) {
      const error = `amount ${inv.amount} != expected ${o.totalMnt}`;
      await tx.update(s.payments).set({ status: "amount_mismatch", paidAt, paidAmountMnt: inv.amount, error, updatedAt: now }).where(eq(s.payments.id, p.id));
      await tx.insert(s.paymentEvents).values({ invoiceId, orderId: o.id, source, type: "amount_mismatch", error });
      return { outcome: "mismatch", orderId: o.id };
    }

    let outcome: PaidOutcome;
    if (o.status === "pending") outcome = "paid";
    else if (o.status === "cancelled") outcome = (await reReserve(tx, o.id)) ? "late_paid" : "needs_refund";
    else outcome = "needs_refund";

    const needsRefund = outcome === "needs_refund";
    await tx
      .update(s.payments)
      .set({
        status: needsRefund ? "paid_needs_refund" : "paid",
        paidAt,
        paidAmountMnt: inv.amount,
        error: needsRefund ? (o.status === "cancelled" ? "late payment, stock no longer available" : `order already ${o.status}`) : null,
        updatedAt: now,
      })
      .where(eq(s.payments.id, p.id));
    await tx.insert(s.paymentEvents).values({ invoiceId, orderId: o.id, source, type: outcome });

    if (needsRefund) {
      await tx.insert(s.orderEvents).values({
        orderId: o.id,
        status: o.status,
        actor: "QPay",
        note: `${formatPrice(inv.amount)} төлбөр орсон боловч захиалгыг биелүүлэх боломжгүй. Буцаалт шаардлагатай.`,
      });
      return { outcome, orderId: o.id };
    }

    await tx.update(s.orders).set({ status: "paid", holdExpiresAt: null, updatedAt: now }).where(eq(s.orders.id, o.id));
    await tx.insert(s.orderEvents).values({
      orderId: o.id,
      status: "paid",
      actor: "QPay",
      note: outcome === "late_paid" ? "Хожуу төлбөр: нөөцийг дахин баталгаажуулав" : undefined,
    });
    // The purchased lines leave the shopper's bag.
    if (o.userId) {
      await tx.execute(sql`
        delete from cart_items where cart_id in (select id from carts where user_id = ${o.userId})
          and variant_id in (select variant_id from order_items where order_id = ${o.id} and variant_id is not null)`);
    }
    // Low stock is announced on a real sale only (an abandoned checkout never alerts).
    const low = await tx.execute<{ sku: string; name: string; stock: number }>(sql`
      select v.sku, oi.name, v.stock from order_items oi join product_variants v on v.id = oi.variant_id
      where oi.order_id = ${o.id} and v.stock <= v.low_stock_threshold and v.stock + oi.qty > v.low_stock_threshold`);
    return { outcome, orderId: o.id, lowStock: low.rows };
  });
}

/** Work that follows a confirmed payment; safe to run more than once (each step is claimed in the DB). */
export async function afterPaid(r: MarkPaidResult) {
  if (!r.orderId) return;
  if (r.outcome === "paid" || r.outcome === "late_paid") {
    await Promise.allSettled([sendConfirmation(r.orderId), issueReceipt(r.orderId)]);
    if (r.lowStock?.length) {
      await alertAdmin(`low_stock:${r.lowStock.map((l) => l.sku).join(",")}`, `Нөөц багассан:\n${r.lowStock.map((l) => `${l.name} (${l.sku}): ${l.stock} үлдсэн`).join("\n")}`, {
        orderId: r.orderId,
      });
    }
  } else if (r.outcome === "needs_refund") {
    await notifyNeedsRefund(r.orderId);
  } else if (r.outcome === "mismatch") {
    await alertAdmin(`amount_mismatch:${r.orderId}`, `${orderNumber(r.orderId)}: QPay-ийн дүн захиалгын дүнтэй таарахгүй байна. Захиалга төлөгдсөн гэж тооцогдоогүй.`, {
      orderId: r.orderId,
    });
  }
}

export async function orderWithItems(orderId: number) {
  const [o] = await db.select().from(s.orders).where(eq(s.orders.id, orderId));
  const items = o ? await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, orderId)) : [];
  return o ? { ...o, items } : undefined;
}

const PAID_STATES = ["paid", "processing", "shipped", "delivered", "partially_refunded"] as const;

/**
 * Order confirmation email, at most once: the row is claimed (confirmationEmailSentAt set) before sending. A failed
 * send releases the claim so the cron retries; the "sent" event is recorded only after Resend accepted the message.
 */
export async function sendConfirmation(orderId: number) {
  const [claimed] = await db
    .update(s.orders)
    .set({ confirmationEmailSentAt: new Date() })
    .where(and(eq(s.orders.id, orderId), isNull(s.orders.confirmationEmailSentAt), inArray(s.orders.status, [...PAID_STATES])))
    .returning({ id: s.orders.id });
  if (!claimed) return "skipped" as const;
  const o = (await orderWithItems(orderId))!;
  const res = await sendEmail({ ...confirmationEmail(o), idempotencyKey: `order-confirmation-${o.id}` });
  if (res.sent) {
    await db.insert(s.orderEvents).values({ orderId, status: o.status, actor: "Систем", note: `Баталгаажуулах имэйл илгээв (${o.email})` });
    return "sent" as const;
  }
  if (res.reason === "failed") {
    await db.update(s.orders).set({ confirmationEmailSentAt: null }).where(eq(s.orders.id, orderId));
    await db.insert(s.paymentEvents).values({ orderId, source: "system", type: "email_failed", error: res.error?.slice(0, 500) });
  }
  return res.reason;
}

function confirmationEmail(o: NonNullable<Awaited<ReturnType<typeof orderWithItems>>>) {
  const lines = o.items.map((i) => `• ${i.name}${i.options ? ` (${i.options})` : ""} × ${i.qty} — ${formatPrice(i.unitPriceMnt * i.qty)}`);
  return {
    to: o.email,
    subject: `${orderNumber(o.id)} захиалга баталгаажлаа`,
    text: [
      `Сайн байна уу,`,
      ``,
      `Таны ${orderNumber(o.id)} захиалгын төлбөр амжилттай төлөгдлөө. Баярлалаа!`,
      ``,
      ...lines,
      `${SHIPPING[o.shippingMethod].label}: ${o.shippingMnt ? formatPrice(o.shippingMnt) : "Үнэгүй"}`,
      `Нийт: ${formatPrice(o.totalMnt)} (НӨАТ орсон)`,
      ``,
      `И-баримт автоматаар олгогдоно. Хүргэлтийн мэдээллийг утсаар мэдэгдэнэ.`,
    ].join("\n"),
  };
}

/** Admin "resend confirmation": a fresh send (new idempotency key); logged on the order only once Resend accepted it. */
export async function resendConfirmation(orderId: number, actor: string) {
  const o = await orderWithItems(orderId);
  if (!o) return { sent: false as const, reason: "not_found" as const };
  if (!(PAID_STATES as readonly string[]).includes(o.status)) return { sent: false as const, reason: "not_paid" as const };
  const res = await sendEmail({ ...confirmationEmail(o), idempotencyKey: `order-confirmation-${o.id}-resend-${crypto.randomUUID()}` });
  if (res.sent) {
    await db.insert(s.orderEvents).values({ orderId, status: o.status, actor, note: `Баталгаажуулах имэйлийг дахин илгээв (${o.email})` });
    await db.update(s.orders).set({ confirmationEmailSentAt: sql`coalesce(${s.orders.confirmationEmailSentAt}, now())` }).where(eq(s.orders.id, orderId));
  }
  return res;
}

/** Late payment that can't be fulfilled: tell the shopper (refund by bank transfer) and the admin. */
async function notifyNeedsRefund(orderId: number) {
  const o = await orderWithItems(orderId);
  if (!o) return;
  await sendEmail({
    to: o.email,
    subject: `${orderNumber(o.id)}: таны төлбөрийг буцаан олгоно`,
    text: [
      `Сайн байна уу,`,
      ``,
      `${orderNumber(o.id)} захиалгын ${formatPrice(o.totalMnt)} төлбөр бидэнд орсон боловч захиалгын хугацаа дууссаны дараа төлөгдсөн тул бараа дууссан байна.`,
      `Төлбөрийг бүтнээр нь буцаан шилжүүлнэ. Мөнгө хүлээн авах дансны дугаар, эзэмшигчийн нэрээ энэ имэйлд хариу бичиж илгээнэ үү.`,
      ``,
      `Төвөг удсанд хүлцэл өчье.`,
    ].join("\n"),
    idempotencyKey: `needs-refund-${o.id}`,
  });
  await alertAdmin(`paid_needs_refund:${o.id}`, `${orderNumber(o.id)}: хожуу төлбөр (${formatPrice(o.totalMnt)}) орсон, нөөц дууссан. Буцаалт хийх шаардлагатай.`, { orderId });
}

/* ---------- eBarimt (plan §4.3) ---------- */

/**
 * POST /ebarimt/receipts body in a fixed field order, rebuilt from immutable data (order snapshot, receipt row), so a
 * retry resends the same bytes. seq 1 itemizes the order; a later seq (re-issued after a partial refund) is one line
 * for the amount still kept (`name` instead of `items`, as the API allows).
 */
export function receiptBody(o: NonNullable<Awaited<ReturnType<typeof orderWithItems>>>, receipt: { seq: number; amountMnt: number } = { seq: 1, amountMnt: o.totalMnt }) {
  const buyer = {
    ...(o.ebarimtType === "org" && o.ebarimtRegNo ? { customerRegNo: o.ebarimtRegNo } : {}),
    ...(o.ebarimtType === "citizen" && o.ebarimtConsumerNo ? { consumerNo: o.ebarimtConsumerNo } : {}),
  };
  if (receipt.seq > 1) {
    return JSON.stringify({ amount: receipt.amountMnt, name: `${orderNumber(o.id)} худалдан авалт (буцаалтын дараах дүн)`, paymentCode: "BANK_TRANSFER_QPAY", ...buyer });
  }
  const items = o.items.map((i) => ({ name: [i.name, i.options].filter(Boolean).join(" ").slice(0, 200), qty: i.qty, unitPrice: i.unitPriceMnt }));
  if (o.shippingMnt > 0) items.push({ name: SHIPPING[o.shippingMethod].label, qty: 1, unitPrice: o.shippingMnt });
  return JSON.stringify({ amount: o.totalMnt, items, paymentCode: "BANK_TRANSFER_QPAY", ...buyer });
}

/** Issues receipt seq 1 for a paid order (no-op when it exists and isn't due for a retry). */
export async function issueReceipt(orderId: number) {
  const o = await orderWithItems(orderId);
  if (!o || !(PAID_STATES as readonly string[]).includes(o.status)) return;
  await db
    .insert(s.ebarimtReceipts)
    .values({ orderId, seq: 1, idempotencyKey: `ebarimt-${orderId}-1`, status: "pending", amountMnt: o.totalMnt })
    .onConflictDoNothing();
  const [row] = await db.select().from(s.ebarimtReceipts).where(and(eq(s.ebarimtReceipts.orderId, orderId), eq(s.ebarimtReceipts.seq, 1)));
  return processReceipt(row.id, o);
}

/**
 * One attempt at a pending/unknown receipt. Claimed first (attempts+1), so the post-payment task and the cron never
 * POST it at the same time. RESULT_UNKNOWN and other retryable errors keep the SAME key for up to 24h (resending
 * with a new key could issue a duplicate receipt); after that it is `failed` and the admin is alerted.
 */
export async function processReceipt(receiptId: number, order?: Awaited<ReturnType<typeof orderWithItems>>) {
  const [r] = await db
    .update(s.ebarimtReceipts)
    .set({ attempts: sql`${s.ebarimtReceipts.attempts} + 1`, updatedAt: new Date() })
    .where(
      and(
        eq(s.ebarimtReceipts.id, receiptId),
        inArray(s.ebarimtReceipts.status, ["pending", "unknown"]),
        or(eq(s.ebarimtReceipts.attempts, 0), lt(s.ebarimtReceipts.updatedAt, sql`now() - interval '2 minutes'`)),
        gt(s.ebarimtReceipts.createdAt, sql`now() - interval '24 hours'`),
      ),
    )
    .returning();
  if (!r) return "skipped" as const;
  const o = order ?? (await orderWithItems(r.orderId))!;
  try {
    const res = await createReceipt(r.idempotencyKey, receiptBody(o, r));
    await db
      .update(s.ebarimtReceipts)
      .set({
        status: "issued",
        ddtd: res.ddtd,
        vatMnt: Math.round(res.vat),
        // Only the first response carries these; an idempotent replay returns null, so never overwrite with null.
        ...(res.lottery ? { lottery: res.lottery } : {}),
        ...(res.qrData ? { qrData: res.qrData } : {}),
        issuedAt: new Date(),
        error: null,
        updatedAt: new Date(),
      })
      .where(eq(s.ebarimtReceipts.id, r.id));
    return "issued" as const;
  } catch (err) {
    const e = err instanceof VerifyError ? err : new VerifyError(0, "UNKNOWN", String(err));
    const error = `${e.code} (${e.status}): ${e.message}`.slice(0, 500);
    // Fixable account problems (balance, settings) and transient errors stay retryable with the same key.
    const status = e.code === "RESULT_UNKNOWN" ? "unknown" : e.retryable || e.needsAdmin ? r.status : "failed";
    await db.update(s.ebarimtReceipts).set({ status, error, updatedAt: new Date() }).where(eq(s.ebarimtReceipts.id, r.id));
    if (e.needsAdmin || status === "failed") {
      await alertAdmin(`ebarimt:${e.code}`, `${orderNumber(r.orderId)}: И-баримт олгож чадсангүй. ${error}`, { orderId: r.orderId });
    }
    return status;
  }
}

/* ---------- Status checks: poll, callback, cron ---------- */

/**
 * Pay-page poll and success-page check. At most one Verify.MN GET per order every 3s across all tabs and instances:
 * the lastCheckedAt update is the throttle. Also covers an order whose hold ran out (a late payment still counts).
 */
export async function refreshPayment(orderId: number, source: PaymentEventSource = "poll"): Promise<MarkPaidResult | null> {
  const [p] = await db
    .update(s.payments)
    .set({ lastCheckedAt: new Date() })
    .where(
      and(
        eq(s.payments.orderId, orderId),
        eq(s.payments.status, "open"),
        or(isNull(s.payments.lastCheckedAt), lt(s.payments.lastCheckedAt, sql`now() - interval '3 seconds'`)),
      ),
    )
    .returning();
  if (!p?.invoiceId) return null;
  const inv = await getInvoice(p.invoiceId, 3000);
  if (inv.status === "PAID") return markPaid(p.invoiceId, source, inv);
  if (inv.status === "EXPIRED") {
    await db.update(s.payments).set({ status: "expired", updatedAt: new Date() }).where(and(eq(s.payments.id, p.id), eq(s.payments.status, "open")));
  }
  return { outcome: "not_paid", orderId };
}

export type CallbackResult = { status: 200 | 401 | 503; result?: MarkPaidResult };

/**
 * GET /api/verify/qpay/callback?order=<id>&invoiceId=…&status=PAID&amount=…&paidAt=…
 * `pathAndQuery` must be exactly as received (it is what Verify.MN signed). The query values are NOT trusted: the
 * invoice is re-read with GET /qpay/invoices/{id}. 2xx tells Verify.MN to stop; 503 makes it retry (1, 5, 30 min, 2 h).
 */
export async function handleQpayCallback(pathAndQuery: string, signature: string | null, nowSec?: number): Promise<CallbackResult> {
  const env = paymentEnv();
  if (!verifyCallbackSignature(pathAndQuery, signature, [env.VERIFY_MN_CALLBACK_SECRET, env.VERIFY_MN_CALLBACK_SECRET_PREVIOUS], nowSec)) {
    console.warn(`[qpay-callback] bad signature (${redactSignature(signature)})`);
    await db.insert(s.paymentEvents).values({ source: "callback", type: "bad_signature", error: "invalid or stale x-verify-signature" });
    return { status: 401 };
  }
  const q = new URL(pathAndQuery, "http://callback.local").searchParams;
  const invoiceId = q.get("invoiceId") ?? "";
  const orderId = Number(q.get("order"));
  const [p] = invoiceId ? await db.select({ orderId: s.payments.orderId }).from(s.payments).where(eq(s.payments.invoiceId, invoiceId)) : [];
  if (!p || p.orderId !== orderId) {
    // Signed but not ours (or tampered order param): permanent, so 200 to stop retries, and keep a record.
    await db.insert(s.paymentEvents).values({ invoiceId: invoiceId || null, orderId: Number.isFinite(orderId) ? orderId : null, source: "callback", type: "unknown_invoice", error: "no matching payment" });
    return { status: 200 };
  }
  try {
    const inv = await getInvoice(invoiceId, 1500);
    const result = await markPaid(invoiceId, "callback", inv);
    if (result.outcome === "not_paid") return { status: 503, result }; // Verify says PAID but GET doesn't (yet): retry later
    return { status: 200, result };
  } catch (err) {
    const error = err instanceof Error ? err.message.slice(0, 500) : String(err);
    await db.insert(s.paymentEvents).values({ invoiceId, orderId, source: "callback", type: "callback_failed", error });
    return { status: 503 };
  }
}

/**
 * Cron (every 5 min): the safety net for lost callbacks and crashed post-payment work. Bounded per run.
 */
export async function reconcile(opts: { budgetMs?: number; limit?: number } = {}) {
  const deadline = Date.now() + (opts.budgetMs ?? 45_000);
  const limit = opts.limit ?? 50;
  const summary = { released: 0, checked: 0, paid: 0, expired: 0, emails: 0, receipts: 0, errors: 0 };
  const inTime = () => Date.now() < deadline;

  summary.released = await releaseExpiredHolds(limit);

  // 1. Open invoices: callback lost? (one GET each, oldest check first)
  const open = await db
    .select()
    .from(s.payments)
    .where(and(eq(s.payments.status, "open"), or(isNull(s.payments.lastCheckedAt), lt(s.payments.lastCheckedAt, sql`now() - interval '60 seconds'`))))
    .orderBy(sql`${s.payments.lastCheckedAt} asc nulls first`)
    .limit(limit);
  for (const p of open) {
    if (!inTime() || !p.invoiceId) break;
    summary.checked++;
    try {
      await db.update(s.payments).set({ lastCheckedAt: new Date() }).where(eq(s.payments.id, p.id));
      const inv = await getInvoice(p.invoiceId, 3000);
      if (inv.status === "PAID") {
        const r = await markPaid(p.invoiceId, "cron", inv);
        await afterPaid(r);
        if (r.outcome === "paid" || r.outcome === "late_paid") summary.paid++;
      } else if (inv.status === "EXPIRED") {
        await db.update(s.payments).set({ status: "expired", updatedAt: new Date() }).where(and(eq(s.payments.id, p.id), eq(s.payments.status, "open")));
        summary.expired++;
      }
    } catch (err) {
      summary.errors++;
      await db.insert(s.paymentEvents).values({ invoiceId: p.invoiceId, orderId: p.orderId, source: "cron", type: "check_failed", error: String(err).slice(0, 500) });
    }
  }

  // 2. Paid orders whose confirmation email or receipt never happened (after() crashed, Resend/eBarimt was down).
  //    Only real QPay sales count: seed history (invoice ids "seed-…") is never emailed or receipted.
  const recentlyPaid = (window: string) => sql`exists (
      select 1 from payments p where p.order_id = o.id and p.status = 'paid'
        and p.invoice_id not like 'seed-%' and p.paid_at > now() - ${window}::interval)`;
  const missingEmail = await db.execute<{ id: number }>(sql`
    select o.id from orders o
    where o.status in ('paid', 'processing', 'shipped', 'delivered', 'partially_refunded')
      and o.confirmation_email_sent_at is null and ${recentlyPaid("7 days")}
    limit ${limit}`);
  for (const o of missingEmail.rows) if (inTime() && (await sendConfirmation(o.id)) === "sent") summary.emails++;

  const missingReceipt = await db.execute<{ id: number }>(sql`
    select o.id from orders o
    where o.status in ('paid', 'processing', 'shipped', 'delivered') and ${recentlyPaid("24 hours")}
      and not exists (select 1 from ebarimt_receipts r where r.order_id = o.id)
    limit ${limit}`);
  for (const o of missingReceipt.rows) if (inTime() && (await issueReceipt(o.id)) === "issued") summary.receipts++;

  const retry = await db
    .select({ id: s.ebarimtReceipts.id })
    .from(s.ebarimtReceipts)
    .where(and(inArray(s.ebarimtReceipts.status, ["pending", "unknown"]), lt(s.ebarimtReceipts.updatedAt, sql`now() - interval '2 minutes'`)))
    .limit(limit);
  for (const r of retry) if (inTime() && (await processReceipt(r.id)) === "issued") summary.receipts++;

  // 3. Receipts still unresolved after the 24h idempotency window: stop and hand over to a human.
  const stale = await db
    .update(s.ebarimtReceipts)
    .set({ status: "failed", error: sql`coalesce(${s.ebarimtReceipts.error}, '') || ' | gave up after 24h'`, updatedAt: new Date() })
    .where(and(inArray(s.ebarimtReceipts.status, ["pending", "unknown"]), lt(s.ebarimtReceipts.createdAt, sql`now() - interval '24 hours'`)))
    .returning({ orderId: s.ebarimtReceipts.orderId });
  for (const r of stale) await alertAdmin(`ebarimt:stale:${r.orderId}`, `${orderNumber(r.orderId)}: И-баримт 24 цагийн дотор баталгаажсангүй. eBarimt системд гараар шалгана уу.`, r);

  await db.delete(s.rateLimits).where(lt(s.rateLimits.windowStart, sql`now() - interval '1 day'`));
  return summary;
}
