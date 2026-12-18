import "server-only";
import { createHash } from "node:crypto";
import { and, asc, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import * as s from "@/db/schema";
import type { Address, EbarimtType } from "@/db/schema";
import { FREE_SHIPPING_THRESHOLD_MNT, HOLD_MINUTES, QPAY_MAX_MNT, QPAY_MIN_MNT, SHIPPING, STORE_NAME, type ShippingMethod } from "@/lib/config";
import { paymentEnv } from "@/lib/env";
import { createInvoice, invoiceBody, VerifyError } from "@/lib/verifymn";
import { formatPrice, orderNumber } from "@/lib/utils";
import { alertAdmin } from "@/server/ops";

// Checkout core (plan §4.2 steps 1–3). No Next.js request APIs in here, so it is unit-testable; the server actions
// in src/server/checkout-actions.ts add auth, cookies, cache tags and redirects around it.

/** A problem the shopper can act on; its message is shown as-is. */
export class CheckoutError extends Error {}

export type CheckoutDetails = {
  address: Address;
  shippingMethod: ShippingMethod;
  ebarimtType: EbarimtType;
  ebarimtRegNo?: string;
  ebarimtConsumerNo?: string;
};

/** Standard delivery is free at or above the threshold; express always costs its price. */
export const shippingFor = (method: ShippingMethod, subtotalMnt: number) =>
  method === "standard" && subtotalMnt >= FREE_SHIPPING_THRESHOLD_MNT ? 0 : SHIPPING[method].priceMnt;

export const qpayCallbackUrl = (orderId: number) => `${paymentEnv().NEXT_PUBLIC_APP_URL}/api/verify/qpay/callback?order=${orderId}`;

const PAYABLE_DESCRIPTION = (orderId: number) => `${orderNumber(orderId)} ${STORE_NAME}`;

async function cartLines(tx: Tx, cartId: string) {
  return tx
    .select({
      variantId: s.productVariants.id,
      productId: s.products.id,
      name: s.products.name,
      sku: s.productVariants.sku,
      color: s.productVariants.color,
      size: s.productVariants.size,
      priceMnt: s.productVariants.priceMnt,
      qty: s.cartItems.qty,
      colors: s.products.colors,
      image: sql<string | null>`(select url from product_media m where m.product_id = ${s.products.id} and m.type = 'image' order by m.position limit 1)`,
    })
    .from(s.cartItems)
    .innerJoin(s.productVariants, eq(s.productVariants.id, s.cartItems.variantId))
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(and(eq(s.cartItems.cartId, cartId), eq(s.products.status, "active")))
    .orderBy(asc(s.cartItems.createdAt));
}

/** sha256 of the priced lines + delivery method: the same bag reuses its unexpired pending order. */
function hashCart(lines: { variantId: number; qty: number; priceMnt: number }[], method: ShippingMethod) {
  const key = [...lines]
    .sort((a, b) => a.variantId - b.variantId)
    .map((l) => `${l.variantId}:${l.qty}:${l.priceMnt}`)
    .join(",");
  return createHash("sha256").update(`${key}|${method}`).digest("hex");
}

/** Opens payment attempt n+1 for an order: key `order-<id>-<n>`, body frozen for byte-identical retries. */
async function newPaymentAttempt(tx: Tx, orderId: number, amountMnt: number) {
  const [{ n }] = await tx.select({ n: count() }).from(s.payments).where(eq(s.payments.orderId, orderId));
  const [p] = await tx
    .insert(s.payments)
    .values({
      orderId,
      idempotencyKey: `order-${orderId}-${n + 1}`,
      requestBody: invoiceBody(amountMnt, PAYABLE_DESCRIPTION(orderId), qpayCallbackUrl(orderId)),
      amountMnt,
      status: "creating",
    })
    .returning({ id: s.payments.id });
  return p.id;
}

/**
 * Step 1: re-price the cart from the database, reserve stock atomically and open a pending order with a
 * HOLD_MINUTES hold, all in one transaction serialized per user (advisory lock):
 *  - same cart, unexpired pending order -> that order is reused (contact details refreshed);
 *  - other pending orders of this user -> cancelled and their stock put back first;
 *  - a line without enough stock rolls everything back with "Зөвхөн N үлдсэн".
 * Never triggers low-stock alerts: an abandoned hold is not a sale (alerts come from markPaid).
 */
export async function createOrder(user: { id: string; email: string }, cartId: string, details: CheckoutDetails) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);
    const lines = await cartLines(tx, cartId);
    if (!lines.length) throw new CheckoutError("Таны сагс хоосон байна.");

    const subtotalMnt = lines.reduce((n, l) => n + l.priceMnt * l.qty, 0);
    const shippingMnt = shippingFor(details.shippingMethod, subtotalMnt);
    const totalMnt = subtotalMnt + shippingMnt;
    if (totalMnt < QPAY_MIN_MNT || totalMnt > QPAY_MAX_MNT) {
      throw new CheckoutError(`QPay-ээр ${formatPrice(QPAY_MIN_MNT)}–${formatPrice(QPAY_MAX_MNT)} хүртэлх дүнг төлөх боломжтой.`);
    }
    const cartHash = hashCart(lines, details.shippingMethod);
    const contact = {
      phone: details.address.phone,
      shippingAddress: details.address,
      shippingMethod: details.shippingMethod,
      ebarimtType: details.ebarimtType,
      ebarimtRegNo: details.ebarimtType === "org" ? (details.ebarimtRegNo ?? null) : null,
      ebarimtConsumerNo: details.ebarimtType === "citizen" ? (details.ebarimtConsumerNo ?? null) : null,
    };

    const pending = await tx
      .select({ id: s.orders.id, cartHash: s.orders.cartHash, holdExpiresAt: s.orders.holdExpiresAt })
      .from(s.orders)
      .where(and(eq(s.orders.userId, user.id), eq(s.orders.status, "pending")));
    for (const o of pending) {
      if (o.cartHash === cartHash && o.holdExpiresAt && o.holdExpiresAt.getTime() > Date.now()) {
        await tx.update(s.orders).set({ ...contact, updatedAt: new Date() }).where(eq(s.orders.id, o.id));
        const [live] = await tx
          .select({ id: s.payments.id })
          .from(s.payments)
          .where(and(eq(s.payments.orderId, o.id), inArray(s.payments.status, ["creating", "open"])));
        if (!live) await newPaymentAttempt(tx, o.id, totalMnt);
        return { orderId: o.id, reused: true };
      }
      await releaseOrderTx(tx, o.id, "Сагс өөрчлөгдсөн тул шинэ захиалгаар солигдов", "Систем");
    }

    for (const l of lines) {
      const [held] = await tx
        .update(s.productVariants)
        .set({ stock: sql`${s.productVariants.stock} - ${l.qty}` })
        .where(and(eq(s.productVariants.id, l.variantId), gte(s.productVariants.stock, l.qty)))
        .returning({ id: s.productVariants.id });
      if (!held) {
        const [{ stock }] = await tx.select({ stock: s.productVariants.stock }).from(s.productVariants).where(eq(s.productVariants.id, l.variantId));
        throw new CheckoutError(stock ? `“${l.name}” зөвхөн ${stock} үлдсэн байна. Тоог багасгаад дахин оролдоно уу.` : `“${l.name}” дөнгөж сая дууслаа.`);
      }
    }

    const [order] = await tx
      .insert(s.orders)
      .values({
        userId: user.id,
        email: user.email,
        status: "pending",
        subtotalMnt,
        shippingMnt,
        totalMnt,
        paymentMethod: "qpay",
        cartHash,
        holdExpiresAt: sql`now() + make_interval(mins => ${HOLD_MINUTES})`,
        ...contact,
      })
      .returning({ id: s.orders.id });
    await tx.insert(s.orderItems).values(
      lines.map((l) => ({
        orderId: order.id,
        productId: l.productId,
        variantId: l.variantId,
        name: l.name,
        sku: l.sku,
        options: [l.color, l.size].filter(Boolean).join(" · ") || null,
        imageUrl: l.colors.find((c) => c.name === l.color)?.image ?? l.image ?? "",
        unitPriceMnt: l.priceMnt,
        qty: l.qty,
      })),
    );
    await tx.insert(s.orderEvents).values({ orderId: order.id, status: "pending", actor: "Худалдан авагч" });
    await newPaymentAttempt(tx, order.id, totalMnt);
    return { orderId: order.id, reused: false };
  });
}

export type EnsureInvoiceResult = { ok: true } | { ok: false; message: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Step 2 (outside any transaction): create the QPay invoice for the order's live payment. Timeouts, 5xx, 424, 429 and
 * 409 IDEMPOTENCY_IN_PROGRESS are retried with the SAME key and the SAME stored body. If it still fails, the payment is
 * create_failed, the order is cancelled (stock back), the admin is alerted and the shopper gets a clear message.
 */
export async function ensureInvoice(orderId: number, opts: { attempts?: number; backoffMs?: number[] } = {}): Promise<EnsureInvoiceResult> {
  const attempts = opts.attempts ?? 3;
  const backoff = opts.backoffMs ?? [500, 1500];
  const [p] = await db
    .select()
    .from(s.payments)
    .where(and(eq(s.payments.orderId, orderId), inArray(s.payments.status, ["creating", "open"])));
  if (!p) return { ok: false, message: "Энэ захиалгын төлбөрийг үүсгэх боломжгүй байна." };
  if (p.status === "open") return { ok: true };

  let failure: VerifyError | undefined;
  for (let i = 0; i < attempts; i++) {
    try {
      const inv = await createInvoice(p.idempotencyKey, p.requestBody);
      await db
        .update(s.payments)
        .set({
          status: "open",
          invoiceId: inv.invoiceId,
          qrText: inv.qrText,
          qrImage: inv.qrImage,
          urls: inv.urls,
          expiresAt: new Date(inv.expiresAt),
          error: null,
          updatedAt: new Date(),
        })
        .where(and(eq(s.payments.id, p.id), eq(s.payments.status, "creating")));
      await db.insert(s.paymentEvents).values({ invoiceId: inv.invoiceId, orderId, source: "system", type: "invoice_created" });
      return { ok: true };
    } catch (err) {
      failure = err instanceof VerifyError ? err : new VerifyError(0, "UNKNOWN", err instanceof Error ? err.message : String(err));
      if (!failure.retryable) break;
      if (i < attempts - 1) await sleep(backoff[Math.min(i, backoff.length - 1)] ?? 0);
    }
  }

  const error = `${failure!.code} (${failure!.status}): ${failure!.message}`.slice(0, 500);
  await db.update(s.payments).set({ status: "create_failed", error, updatedAt: new Date() }).where(and(eq(s.payments.id, p.id), eq(s.payments.status, "creating")));
  await db.insert(s.paymentEvents).values({ orderId, source: "system", type: "invoice_create_failed", error });
  await alertAdmin(
    `verify:${failure!.code}`,
    `${orderNumber(orderId)}: QPay нэхэмжлэх үүсгэж чадсангүй. ${error}${failure!.needsAdmin ? "\nVerify.MN Developer Console-д төслийн тохиргоо/үлдэгдлийг шалгана уу." : ""}`,
    { orderId },
  );
  await releaseOrder(orderId, "Төлбөрийн нэхэмжлэх үүсгэж чадсангүй", "Систем");
  return { ok: false, message: "Төлбөрийн систем түр ажиллахгүй байна. Таны сагс хадгалагдсан тул хэсэг хугацааны дараа дахин оролдоно уу." };
}

/**
 * Cancels a still-pending order and puts its stock back (only a pending order: one that is paid by now is left alone).
 * An already-created QPay invoice cannot be cancelled (no API) and stays payable for 24h; the payment stays `open`
 * so the cron keeps watching it, and a late payment re-reserves stock or becomes `paid_needs_refund` (markPaid).
 */
export async function releaseOrderTx(tx: Tx, orderId: number, note: string, actor: string) {
  const [o] = await tx
    .update(s.orders)
    .set({ status: "cancelled", holdExpiresAt: null, updatedAt: new Date() })
    .where(and(eq(s.orders.id, orderId), eq(s.orders.status, "pending")))
    .returning({ id: s.orders.id });
  if (!o) return false;
  const items = await tx.select({ variantId: s.orderItems.variantId, qty: s.orderItems.qty }).from(s.orderItems).where(eq(s.orderItems.orderId, orderId));
  for (const it of items) {
    if (it.variantId) await tx.update(s.productVariants).set({ stock: sql`${s.productVariants.stock} + ${it.qty}` }).where(eq(s.productVariants.id, it.variantId));
  }
  await tx.insert(s.orderEvents).values({ orderId, status: "cancelled", note, actor });
  // An invoice that was never created can't be paid; close the attempt.
  await tx
    .update(s.payments)
    .set({ status: "create_failed", error: "order released before the invoice was created", updatedAt: new Date() })
    .where(and(eq(s.payments.orderId, orderId), eq(s.payments.status, "creating")));
  return true;
}

export const releaseOrder = (orderId: number, note: string, actor: string) => db.transaction((tx) => releaseOrderTx(tx, orderId, note, actor));

/** The shopper cancels their own unpaid order. */
export async function cancelOwnOrder(userId: string, orderId: number) {
  return db.transaction(async (tx) => {
    const [own] = await tx
      .select({ id: s.orders.id })
      .from(s.orders)
      .where(and(eq(s.orders.id, orderId), eq(s.orders.userId, userId)))
      .for("update");
    return own ? releaseOrderTx(tx, orderId, "Худалдан авагч цуцалсан", "Худалдан авагч") : false;
  });
}

/** Cron + lazy reads: release holds that ran out (the invoice itself is still watched for 24h). */
export async function releaseExpiredHolds(limit = 50) {
  const due = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.status, "pending"), lt(s.orders.holdExpiresAt, sql`now()`)))
    .limit(limit);
  let released = 0;
  for (const o of due) if (await releaseOrder(o.id, "Төлбөрийн хугацаа дууссан", "Систем")) released++;
  return released;
}
