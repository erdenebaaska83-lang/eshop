import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth/server";
import { LOW_STOCK, type AdminOrder, type AdminOrderDetail, type CustomerOrder, type CustomerOrderDetail } from "@/lib/catalog";
import { TIME_ZONE } from "@/lib/config";
import { formatPrice, orderNumber } from "@/lib/utils";
import { getAllProducts } from "@/server/catalog";
import { releaseOrder } from "@/server/checkout";
import { myReviews, reviewableProductIds } from "@/server/reviews";

// Orders are read fresh (never cached): per-user or admin-only, and they change with every status update.

/** Parses "1042" or "ORD-1042"; anything else is not an order id. */
export function parseOrderId(raw: string): number | null {
  const m = /^(?:ORD-)?(\d{1,9})$/i.exec(raw.trim());
  return m ? Number(m[1]) : null;
}

/* ---------- Shopper ---------- */

type OrderRow = typeof s.orders.$inferSelect;
const iso = (d: Date | null | undefined) => d?.toISOString();

/**
 * The shopper's view of an order: no admin actors, internal notes, bank references or emails. The timeline keeps
 * the first event of each status (later rows with the same status are internal notes such as "email sent").
 */
function toCustomer(o: AdminOrder, row: OrderRow): CustomerOrder {
  const seen = new Set<string>();
  return {
    id: o.id,
    number: o.number,
    date: o.date,
    status: o.status,
    items: o.items,
    subtotalMnt: o.subtotalMnt,
    shippingMnt: o.shippingMnt,
    totalMnt: o.totalMnt,
    refundedMnt: o.refundedMnt,
    shippingMethod: o.shippingMethod,
    driver: o.carrier ? { name: o.carrier, phone: o.trackingNumber } : undefined,
    shippingAddress: o.shippingAddress,
    holdExpiresAt: o.status === "pending" ? iso(row.holdExpiresAt) : undefined,
    events: o.events.filter((e) => !seen.has(e.status) && seen.add(e.status)).map((e) => ({ status: e.status, at: e.at })),
  };
}

/** Expired holds of this shopper are released on read (cron does the same every 5 minutes). */
async function releaseMyExpired(rows: OrderRow[]) {
  const due = rows.filter((o) => o.status === "pending" && o.holdExpiresAt && o.holdExpiresAt.getTime() < Date.now());
  for (const o of due) await releaseOrder(o.id, "Төлбөрийн хугацаа дууссан", "Систем");
  return due.length > 0;
}

/** The signed-in shopper's orders, newest first. */
export async function getMyOrders(): Promise<CustomerOrder[]> {
  const user = await requireUser("/account/orders");
  const read = () => db.select().from(s.orders).where(eq(s.orders.userId, user.id)).orderBy(desc(s.orders.createdAt));
  let rows = await read();
  if (await releaseMyExpired(rows)) rows = await read();
  return (await hydrate(rows)).map((o, i) => toCustomer(o, rows[i]));
}

/**
 * The signed-in shopper's own order, or undefined. Ownership is part of the WHERE clause, so another
 * customer's id (or a guest/seed order with user_id NULL) is indistinguishable from a missing one.
 */
export async function getMyOrder(rawId: string): Promise<CustomerOrderDetail | undefined> {
  const id = parseOrderId(rawId);
  const user = await requireUser(`/account/orders/${encodeURIComponent(rawId)}`);
  if (id === null) return undefined;
  const read = () => db.select().from(s.orders).where(and(eq(s.orders.id, id), eq(s.orders.userId, user.id)));
  let rows = await read();
  if (!rows.length) return undefined;
  if (await releaseMyExpired(rows)) rows = await read();
  const [order] = (await hydrate(rows)).map((o) => toCustomer(o, rows[0]));

  const productIds = [...new Set(order.items.flatMap((i) => (i.productId ? [i.productId] : [])))];
  const [receipts, reviewable, reviews] = await Promise.all([
    db
      .select()
      .from(s.ebarimtReceipts)
      .where(and(eq(s.ebarimtReceipts.orderId, id), eq(s.ebarimtReceipts.status, "issued")))
      .orderBy(desc(s.ebarimtReceipts.seq))
      .limit(1),
    reviewableProductIds(user.id, productIds),
    myReviews(user.id, productIds),
  ]);
  const r = receipts[0];
  return {
    ...order,
    receipt: r ? { ddtd: r.ddtd ?? undefined, lottery: r.lottery ?? undefined, amountMnt: r.amountMnt, issuedAt: iso(r.issuedAt) } : undefined,
    reviewable,
    reviews,
  };
}

/* ---------- Admin ---------- */

/** Rows -> the admin UI shape, with items (+ product slug for links) and the event timeline. */
async function hydrate(rows: OrderRow[]): Promise<AdminOrder[]> {
  if (!rows.length) return [];
  const ids = rows.map((o) => o.id);
  const [items, events] = await Promise.all([
    db
      .select({ item: s.orderItems, slug: s.products.slug })
      .from(s.orderItems)
      .leftJoin(s.products, eq(s.products.id, s.orderItems.productId))
      .where(inArray(s.orderItems.orderId, ids))
      .orderBy(asc(s.orderItems.id)),
    db.select().from(s.orderEvents).where(inArray(s.orderEvents.orderId, ids)).orderBy(asc(s.orderEvents.createdAt), asc(s.orderEvents.id)),
  ]);
  return rows.map((o) => ({
    id: o.id,
    number: orderNumber(o.id),
    date: o.createdAt.toISOString(),
    status: o.status,
    items: items
      .filter((r) => r.item.orderId === o.id)
      .map(({ item, slug }) => ({
        id: item.id,
        productId: item.productId ?? undefined,
        slug: slug ?? "",
        name: item.name,
        sku: item.sku,
        image: item.imageUrl,
        options: item.options ?? undefined,
        unitPriceMnt: item.unitPriceMnt,
        qty: item.qty,
        restockedQty: item.restockedQty,
      })),
    subtotalMnt: o.subtotalMnt,
    shippingMnt: o.shippingMnt,
    totalMnt: o.totalMnt,
    refundedMnt: o.refundedMnt,
    shippingMethod: o.shippingMethod,
    carrier: o.carrier ?? undefined,
    trackingNumber: o.trackingNumber ?? undefined,
    events: events
      .filter((e) => e.orderId === o.id)
      .map((e) => ({ status: e.status, at: e.createdAt.toISOString(), note: e.note ?? undefined, actor: e.actor })),
    customer: { name: o.shippingAddress?.name || o.email, email: o.email, phone: o.phone ?? o.shippingAddress?.phone ?? undefined },
    shippingAddress: o.shippingAddress ?? undefined,
    payment: o.paymentMethod === "qpay" ? "QPay" : (o.paymentMethod ?? "—"),
    ebarimt: { type: o.ebarimtType, regNo: o.ebarimtRegNo ?? undefined, consumerNo: o.ebarimtConsumerNo ?? undefined },
  }));
}

// ponytail: loads every order for the client-side table (fine for a few thousand); paginate in SQL past that.
export async function getAdminOrders() {
  await requireAdmin();
  return hydrate(await db.select().from(s.orders).orderBy(desc(s.orders.createdAt)));
}

/** One order with its QPay invoices, eBarimt receipts and refunds. */
export async function getAdminOrder(rawId: string): Promise<AdminOrderDetail | undefined> {
  await requireAdmin();
  const id = parseOrderId(rawId);
  if (id === null) return undefined;
  const [order] = await hydrate(await db.select().from(s.orders).where(eq(s.orders.id, id)));
  if (!order) return undefined;
  const [payments, receipts, refunds] = await Promise.all([
    db.select().from(s.payments).where(eq(s.payments.orderId, id)).orderBy(asc(s.payments.id)),
    db.select().from(s.ebarimtReceipts).where(eq(s.ebarimtReceipts.orderId, id)).orderBy(asc(s.ebarimtReceipts.seq)),
    db.select().from(s.refunds).where(eq(s.refunds.orderId, id)).orderBy(asc(s.refunds.id)),
  ]);
  return {
    ...order,
    payments: payments.map((p) => ({
      id: p.id,
      invoiceId: p.invoiceId ?? undefined,
      status: p.status,
      amountMnt: p.amountMnt,
      paidAmountMnt: p.paidAmountMnt ?? undefined,
      paidAt: iso(p.paidAt),
      createdAt: p.createdAt.toISOString(),
      error: p.error ?? undefined,
    })),
    receipts: receipts.map((r) => ({
      id: r.id,
      seq: r.seq,
      status: r.status,
      amountMnt: r.amountMnt,
      ddtd: r.ddtd ?? undefined,
      lottery: r.lottery ?? undefined,
      issuedAt: iso(r.issuedAt),
      returnedAt: iso(r.returnedAt),
      error: r.error ?? undefined,
    })),
    refunds: refunds.map((r) => ({ id: r.id, amountMnt: r.amountMnt, bankReference: r.bankReference, reason: r.reason, createdBy: r.createdBy, createdAt: r.createdAt.toISOString() })),
  };
}

const DAY = 86_400_000;
/** YYYY-MM-DD of a moment in Ulaanbaatar time. */
const ubDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(d);
// Money that actually came in: paid orders onward, minus refunds.
const counted = sql`${s.orders.status} not in ('pending', 'cancelled')`;

export type Attention = { key: string; tone: "bad" | "warn"; title: string; detail: string; href?: string; at: string };

export async function getDashboard() {
  await requireAdmin();
  const since = new Date(Date.now() - 91 * DAY);
  const [daily, top, recent, catalog, attention] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(${s.orders.createdAt} at time zone ${TIME_ZONE}, 'YYYY-MM-DD')`,
        orders: sql<number>`count(*)::int`,
        revenueMnt: sql<number>`coalesce(sum(${s.orders.totalMnt} - ${s.orders.refundedMnt}), 0)::bigint`,
      })
      .from(s.orders)
      .where(and(gte(s.orders.createdAt, since), counted))
      .groupBy(sql`1`),
    db
      .select({
        id: s.orderItems.productId,
        units: sql<number>`sum(${s.orderItems.qty})::int`,
        revenueMnt: sql<number>`sum(${s.orderItems.qty}::bigint * ${s.orderItems.unitPriceMnt})::bigint`,
      })
      .from(s.orderItems)
      .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
      .where(and(gte(s.orders.createdAt, new Date(Date.now() - 30 * DAY)), counted, isNotNull(s.orderItems.productId)))
      .groupBy(s.orderItems.productId)
      .orderBy(sql`3 desc`)
      .limit(5),
    db.select().from(s.orders).orderBy(desc(s.orders.createdAt)).limit(6).then(hydrate),
    getAllProducts(),
    getAttention(),
  ]);

  // Dense 90-day series in Ulaanbaatar days (days without orders are zero), oldest first.
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const revenueSeries = Array.from({ length: 90 }, (_, i) => {
    const date = ubDay(new Date(Date.now() - (89 - i) * DAY));
    return { date, orders: byDay.get(date)?.orders ?? 0, revenueMnt: Number(byDay.get(date)?.revenueMnt ?? 0) };
  });

  const products = catalog.products;
  const lowStock = products
    .filter((p) => p.status !== "archived")
    .flatMap((p) => p.variants.map((v) => ({ ...v, productId: p.id, productSlug: p.slug, productName: p.name, image: p.image })))
    .filter((v) => v.stock <= v.lowStockThreshold)
    .sort((a, b) => a.stock - b.stock);
  const topProducts = top.flatMap((t) => {
    const p = products.find((x) => x.id === t.id);
    return p ? [{ id: p.id, name: p.name, image: p.image, units: t.units, revenueMnt: Number(t.revenueMnt) }] : [];
  });

  // Last 30 days vs the 30 before.
  const sum = (rows: typeof revenueSeries, k: "orders" | "revenueMnt") => rows.reduce((n, r) => n + r[k], 0);
  const pct = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null);
  const [last, prev] = [revenueSeries.slice(-30), revenueSeries.slice(-60, -30)];
  const rev = [sum(last, "revenueMnt"), sum(prev, "revenueMnt")];
  const cnt = [sum(last, "orders"), sum(prev, "orders")];
  const aov = [cnt[0] ? rev[0] / cnt[0] : 0, cnt[1] ? rev[1] / cnt[1] : 0];
  const kpis = [
    { label: "Орлого", hint: "Сүүлийн 30 хоног", value: formatPrice(rev[0]), delta: pct(rev[0], rev[1]) },
    { label: "Захиалга", hint: "Сүүлийн 30 хоног", value: cnt[0].toLocaleString("en-US"), delta: pct(cnt[0], cnt[1]) },
    { label: "Дундаж захиалга", hint: "Сүүлийн 30 хоног", value: formatPrice(Math.round(aov[0])), delta: pct(aov[0], aov[1]) },
    { label: "Нөөц багассан", hint: `Босго (${LOW_STOCK} гэх мэт) хүрсэн хувилбар`, value: String(lowStock.length), delta: null },
  ];

  return { kpis, revenueSeries, topProducts, lowStock, recentOrders: recent, attention };
}

/**
 * "Төлбөрийн алдаа": everything about money that needs a person — unrefunded late payments, amount mismatches,
 * eBarimt receipts that failed / are unresolved / no longer match a refunded order — plus recent logged errors.
 */
export async function getAttention(): Promise<Attention[]> {
  const [needsRefund, mismatch, receipts, staleReceipts, errors] = await Promise.all([
    db
      .select({ orderId: s.payments.orderId, amount: s.payments.paidAmountMnt, at: s.payments.paidAt, refunded: s.orders.refundedMnt })
      .from(s.payments)
      .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
      .where(and(eq(s.payments.status, "paid_needs_refund"), sql`${s.orders.refundedMnt} < coalesce(${s.payments.paidAmountMnt}, ${s.payments.amountMnt})`)),
    db
      .select({ orderId: s.payments.orderId, amount: s.payments.paidAmountMnt, expected: s.payments.amountMnt, at: s.payments.updatedAt })
      .from(s.payments)
      .where(eq(s.payments.status, "amount_mismatch")),
    db
      .select({ orderId: s.ebarimtReceipts.orderId, seq: s.ebarimtReceipts.seq, status: s.ebarimtReceipts.status, error: s.ebarimtReceipts.error, at: s.ebarimtReceipts.updatedAt })
      .from(s.ebarimtReceipts)
      .where(and(inArray(s.ebarimtReceipts.status, ["failed", "unknown"]), sql`${s.ebarimtReceipts.seq} = (select max(seq) from ebarimt_receipts r2 where r2.order_id = ${s.ebarimtReceipts.orderId})`)),
    db.execute<{ order_id: number; amount_mnt: number; target: number; updated_at: Date }>(sql`
      select r.order_id, r.amount_mnt, o.total_mnt - o.refunded_mnt as target, r.updated_at
      from ebarimt_receipts r join orders o on o.id = r.order_id
      where r.status = 'issued' and o.status in ('refunded', 'partially_refunded') and r.amount_mnt <> o.total_mnt - o.refunded_mnt
        and r.seq = (select max(seq) from ebarimt_receipts r2 where r2.order_id = r.order_id)`),
    db.select().from(s.paymentEvents).where(isNotNull(s.paymentEvents.error)).orderBy(desc(s.paymentEvents.processedAt)).limit(8),
  ]);
  const href = (id: number | null) => (id ? `/admin/orders/${id}` : undefined);
  const at = (d: Date | null | undefined) => (d ?? new Date()).toISOString();
  return [
    ...needsRefund.map((r) => ({
      key: `refund-${r.orderId}`,
      tone: "bad" as const,
      title: `${orderNumber(r.orderId)}: буцаалт хийх`,
      detail: `Хожуу/давхар төлбөр ${formatPrice(r.amount ?? 0)} орсон, захиалгыг биелүүлэх боломжгүй.`,
      href: href(r.orderId),
      at: at(r.at),
    })),
    ...mismatch.map((r) => ({
      key: `mismatch-${r.orderId}`,
      tone: "bad" as const,
      title: `${orderNumber(r.orderId)}: дүн зөрсөн`,
      detail: `QPay ${formatPrice(r.amount ?? 0)}, хүлээгдэж буй ${formatPrice(r.expected)}. Захиалга төлөгдсөнд тооцогдоогүй.`,
      href: href(r.orderId),
      at: at(r.at),
    })),
    ...receipts.map((r) => ({
      key: `receipt-${r.orderId}-${r.seq}`,
      tone: (r.status === "failed" ? "bad" : "warn") as "bad" | "warn",
      title: `${orderNumber(r.orderId)}: и-баримт ${r.status === "failed" ? "олгогдсонгүй" : "тодорхойгүй"}`,
      detail: r.error ?? "",
      href: href(r.orderId),
      at: at(r.at),
    })),
    ...staleReceipts.rows.map((r) => ({
      key: `adjust-${r.order_id}`,
      tone: "warn" as const,
      title: `${orderNumber(r.order_id)}: и-баримт тохируулах`,
      detail: `И-баримт ${formatPrice(r.amount_mnt)}, буцаалтын дараах дүн ${formatPrice(Number(r.target))}.`,
      href: href(r.order_id),
      at: at(new Date(r.updated_at)),
    })),
    ...errors.map((e) => ({
      key: `event-${e.id}`,
      tone: "warn" as const,
      title: `${e.type}${e.orderId ? ` · ${orderNumber(e.orderId)}` : ""}`,
      detail: e.error ?? "",
      href: href(e.orderId),
      at: e.processedAt.toISOString(),
    })),
  ];
}
