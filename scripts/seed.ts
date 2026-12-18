// Loads the catalog, reviews and ~3 months of sample orders.
//   npm run db:seed                 (refuses if products exist)
//   npm run db:seed -- --reset      (wipes app tables first; never touches neon_auth)
//   npm run db:seed -- --no-orders  (catalog + reviews only)
// Plain Node (type stripping), so imports use explicit .ts paths and no "@/" aliases.
import { Pool } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as s from "../src/db/schema.ts";
import { categories, customers, myOrders, otherOrders, ownerAddress, products, reviewAuthors, reviewTemplates } from "../src/db/seed-data.ts";

type Status = s.OrderStatus;
const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema: s });

// Same constants as src/lib/config.ts (duplicated: plain Node can't resolve "@/").
const FREE_SHIPPING = 200_000;
const SHIPPING = { standard: 5_000, express: 15_000 } as const;
const CARRIER = "Өөрийн хүргэлт";

// Deterministic PRNG (mulberry32) so every seed produces the same store.
let seed = 42;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Anchor "now" to the start of the current UTC day (or SEED_NOW) so re-running the same day gives identical data.
const now = process.env.SEED_NOW ? Date.parse(process.env.SEED_NOW) : Math.floor(Date.now() / DAY) * DAY;

const isProduction = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
const withOrders = !process.argv.includes("--no-orders") && !isProduction;

async function main() {
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(s.products);
  if (count > 0 && !process.argv.includes("--reset")) {
    throw new Error(`Database already has ${count} products. Re-run with --reset to wipe app data (never touches neon_auth).`);
  }
  await db.execute(sql`truncate categories, products, product_variants, product_media, carts, cart_items, wishlist_items,
    orders, order_items, order_events, reviews, ai_usage, payments, payment_events, refunds, ebarimt_receipts,
    rate_limits, admin_alerts restart identity cascade`);

  /* ---------- Catalog ---------- */
  const catRows = await db
    .insert(s.categories)
    .values(categories.map((c, i) => ({ slug: c.slug, name: c.name, description: c.blurb, imageUrl: c.image, position: i })))
    .returning();
  const catId = new Map(catRows.map((c) => [c.slug, c.id]));

  const productRows = await db
    .insert(s.products)
    .values(
      products.map((p, i) => ({
        slug: p.slug,
        name: p.name,
        description: p.description,
        highlights: p.highlights,
        categoryId: catId.get(p.category)!,
        brand: "Maison Studio",
        tags: [...(p.isNew ? ["new-arrival"] : []), ...(p.compareAtMnt ? ["sale"] : [])],
        specs: p.specs,
        colors: (p.colors ?? []).map(({ name, hex, image }) => ({ name, hex, ...(image ? { image } : {}) })),
        status: "active" as const,
        position: i,
        // Fixed timestamps keep re-seeds identical ("Newest" sort follows catalog order).
        createdAt: new Date(now - (products.length - i) * DAY),
        updatedAt: new Date(now - (products.length - i) * DAY),
      })),
    )
    .returning({ id: s.products.id, slug: s.products.slug });
  const productId = new Map(productRows.map((p) => [p.slug, p.id]));

  // One variant per color × size; the product's stock is spread across them, sold-out sizes get 0.
  // SKUs use the Latin color code so they stay ASCII.
  const variantValues = products.flatMap((p) => {
    const colors = p.colors ?? [null];
    const sizes = p.sizes ?? [null];
    const combos = colors.flatMap((color) => sizes.map((size) => ({ color, size })));
    const initials = p.slug.split("-").map((w) => w[0]).join("").toUpperCase();
    return combos.map(({ color, size }, i) => ({
      productId: productId.get(p.slug)!,
      sku: [initials, color?.code, size].filter(Boolean).join("-"),
      color: color?.name ?? null,
      size,
      priceMnt: p.priceMnt,
      compareAtMnt: p.compareAtMnt ?? null,
      stock: size && p.soldOutSizes?.includes(size) ? 0 : Math.max(1, Math.round(p.stock / combos.length) + ((i * 3) % 4) - 1),
      position: i,
    }));
  });
  const variantRows = await db.insert(s.productVariants).values(variantValues).returning();
  const variantFor = (slug: string, options?: string) => {
    const [a, b] = options?.split(" · ") ?? [];
    const pid = productId.get(slug)!;
    const vs = variantRows.filter((v) => v.productId === pid);
    return vs.find((v) => (v.color ?? undefined) === a && (v.size ?? undefined) === b) ?? vs.find((v) => v.color === a || v.size === a) ?? vs[0];
  };

  await db.insert(s.productMedia).values(
    products.flatMap((p) => p.gallery.map((url, i) => ({ productId: productId.get(p.slug)!, url, alt: p.name, position: i }))),
  );

  /* ---------- Reviews (sample content; then denormalize the rating onto products) ---------- */
  const reviewValues = products.flatMap((p, pi) =>
    Array.from({ length: 3 + (pi % 4) }, (_, i) => {
      const t = reviewTemplates[(pi + i) % reviewTemplates.length];
      return {
        productId: productId.get(p.slug)!,
        authorName: reviewAuthors[(pi * 3 + i) % reviewAuthors.length],
        rating: rand() < 0.75 ? 5 : rand() < 0.8 ? 4 : 3,
        title: t.title,
        body: t.body,
        createdAt: new Date(now - Math.floor(rand() * 120) * DAY),
      };
    }),
  );
  await db.insert(s.reviews).values(reviewValues);
  await db.execute(sql`update products p set rating_avg = r.avg, rating_count = r.n
    from (select product_id, round(avg(rating)::numeric, 1)::real as avg, count(*)::int as n from reviews group by product_id) r
    where r.product_id = p.id`);

  if (!withOrders) {
    console.log(`Seeded ${catRows.length} categories, ${productRows.length} products, ${variantRows.length} variants, ${reviewValues.length} reviews (no orders${isProduction ? ": production" : ""}).`);
    return;
  }

  /* ---------- Orders (fictional; @example.com addresses never receive email) ---------- */
  const owner = (
    await db.execute<{ id: string; name: string; email: string }>(
      sql`select id, name, email from neon_auth."user" order by (role = 'admin') desc nulls last, "createdAt" limit 1`,
    )
  ).rows[0];

  type Line = { slug: string; qty: number; options?: string };
  type Draft = {
    at: number;
    status: Status;
    userId: string | null;
    name: string;
    email: string;
    address: s.Address;
    lines: Line[];
    shipping?: "standard" | "express";
    refundedMnt?: number;
    note?: string;
    events?: { status: Status; at: string; note?: string }[];
  };
  const drafts: Draft[] = [];

  if (owner) {
    for (const o of myOrders) {
      drafts.push({
        at: Date.parse(o.events[0].at),
        status: o.status,
        userId: owner.id,
        name: owner.name,
        email: owner.email,
        address: { name: owner.name, ...ownerAddress },
        lines: o.items,
        shipping: o.shipping,
        refundedMnt: o.refundedMnt,
        events: o.events,
      });
    }
  } else console.warn("No Neon Auth user yet: skipping the owner's orders. Sign in once, then re-seed with --reset.");

  for (const [at, status, name, email, district, khoroo, line1, lines, opts = {}] of otherOrders) {
    drafts.push({
      at: Date.parse(at),
      status,
      userId: null,
      name,
      email,
      address: { name, phone: "80000002", city: "Улаанбаатар", district, khoroo, line1 },
      lines: lines.map(([slug, qty, options]) => ({ slug, qty, options })),
      ...opts,
    });
  }

  // History behind the dashboard: ~2-4 orders a day for 90 days, busier on weekends.
  const active = products.filter((p) => p.slug !== "terra-vase-trio");
  for (let daysAgo = 90; daysAgo >= 1; daysAgo--) {
    const dayStart = now - daysAgo * DAY;
    const weekend = [0, 6].includes(new Date(dayStart).getUTCDay());
    const n = Math.round((1.5 + rand() * 2.5) * (weekend ? 1.3 : 1));
    for (let k = 0; k < n; k++) {
      const [name, email, district] = pick(customers);
      const lines = Array.from({ length: 1 + Math.floor(rand() * rand() * 3) }, () => {
        const p = pick(active);
        const color = p.colors ? pick(p.colors).name : undefined;
        const size = p.sizes ? pick(p.sizes.filter((x) => !p.soldOutSizes?.includes(x))) : undefined;
        return { slug: p.slug, qty: rand() < 0.85 ? 1 : 2, options: [color, size].filter(Boolean).join(" · ") || undefined };
      });
      const r = rand();
      const status: Status =
        daysAgo > 7 ? (r < 0.04 ? "refunded" : r < 0.07 ? "cancelled" : "delivered") : daysAgo > 3 ? (r < 0.5 ? "delivered" : "shipped") : r < 0.5 ? "shipped" : "processing";
      drafts.push({
        at: dayStart + Math.floor(rand() * 20 * HOUR),
        status,
        userId: null,
        name,
        email,
        address: {
          name,
          phone: `8${String(Math.floor(rand() * 1e7)).padStart(7, "0")}`,
          city: "Улаанбаатар",
          district,
          khoroo: `${1 + Math.floor(rand() * 20)}-р хороо`,
          line1: `${1 + Math.floor(rand() * 60)}-р байр, ${1 + Math.floor(rand() * 120)} тоот`,
        },
        lines,
        shipping: rand() < 0.15 ? "express" : "standard",
        note: status === "cancelled" ? "Төлбөрийн хугацаа дууссан" : undefined,
      });
    }
  }
  drafts.sort((a, b) => a.at - b.at); // ids grow with time

  // Cancelled seed orders never got paid (hold expired). Every other status went through payment.
  const FLOW: Record<Status, Status[]> = {
    pending: ["pending"],
    paid: ["paid"],
    processing: ["paid", "processing"],
    shipped: ["paid", "processing", "shipped"],
    delivered: ["paid", "processing", "shipped", "delivered"],
    cancelled: ["pending", "cancelled"],
    refunded: ["paid", "processing", "refunded"],
    partially_refunded: ["paid", "processing", "shipped", "delivered", "partially_refunded"],
  };
  const ACTOR: Record<Status, string> = {
    pending: "Хэрэглэгч",
    paid: "QPay",
    processing: "Дэлгүүр",
    shipped: "Дэлгүүр",
    delivered: "Жолооч",
    cancelled: "Систем",
    refunded: "Дэлгүүр",
    partially_refunded: "Дэлгүүр",
  };
  const OFFSETS = [0, 5, 26, 50, 120];

  const built = drafts.map((d) => {
    const items = d.lines.map((l) => {
      const v = variantFor(l.slug, l.options);
      const p = products.find((x) => x.slug === l.slug)!;
      const image = p.colors?.find((c) => c.name === v.color)?.image ?? p.image;
      return { productId: v.productId, variantId: v.id, name: p.name, sku: v.sku, options: l.options ?? null, imageUrl: image, unitPriceMnt: v.priceMnt, qty: l.qty };
    });
    const subtotal = items.reduce((sum, it) => sum + it.unitPriceMnt * it.qty, 0);
    const method = d.shipping ?? "standard";
    const shipping = method === "standard" && subtotal >= FREE_SHIPPING ? 0 : SHIPPING[method];
    const total = subtotal + shipping;
    const events =
      d.events ??
      FLOW[d.status].map((st, i) => ({ status: st, at: new Date(d.at + OFFSETS[i] * HOUR).toISOString(), note: i === FLOW[d.status].length - 1 ? d.note : undefined }));
    const paid = d.status !== "cancelled" && d.status !== "pending";
    const shipped = ["shipped", "delivered", "partially_refunded"].includes(d.status);
    const refunded = d.status === "refunded" ? total : (d.refundedMnt ?? 0);
    return {
      order: {
        userId: d.userId,
        email: d.email,
        phone: d.address.phone,
        status: d.status,
        subtotalMnt: subtotal,
        shippingMnt: shipping,
        taxMnt: 0,
        discountMnt: 0,
        totalMnt: total,
        refundedMnt: refunded,
        shippingAddress: d.address,
        shippingMethod: method,
        paymentMethod: "QPay",
        carrier: shipped ? CARRIER : null,
        trackingNumber: null,
        createdAt: new Date(d.at),
        updatedAt: new Date(Date.parse(events.at(-1)!.at)),
      },
      items,
      events: events.map((e) => ({ status: e.status, note: e.note ?? null, actor: ACTOR[e.status], createdAt: new Date(e.at) })),
      paidAt: paid ? new Date(Date.parse(events.find((e) => e.status === "paid")!.at)) : null,
      refunded,
    };
  });

  const orderRows = await db.insert(s.orders).values(built.map((b) => b.order)).returning({ id: s.orders.id, createdAt: s.orders.createdAt });
  orderRows.forEach((r, i) => {
    if (r.createdAt.getTime() !== built[i].order.createdAt.getTime()) throw new Error("RETURNING order mismatch"); // guards the id mapping below
  });
  await db.insert(s.orderItems).values(built.flatMap((b, i) => b.items.map((it) => ({ ...it, orderId: orderRows[i].id }))));
  await db.insert(s.orderEvents).values(built.flatMap((b, i) => b.events.map((e) => ({ ...e, orderId: orderRows[i].id }))));

  // One settled QPay invoice per order (fake "seed-" ids; the reconcile cron only looks at status 'open').
  await db.insert(s.payments).values(
    built.map((b, i) => {
      const id = orderRows[i].id;
      const body = { amount: b.order.totalMnt, description: `Maison ORD-${id}` };
      return {
        orderId: id,
        invoiceId: `seed-${id}`,
        idempotencyKey: `order-${id}-1`,
        requestBody: JSON.stringify(body),
        amountMnt: b.order.totalMnt,
        status: b.paidAt ? ("paid" as const) : ("expired" as const),
        expiresAt: new Date(b.order.createdAt.getTime() + DAY),
        paidAt: b.paidAt,
        paidAmountMnt: b.paidAt ? b.order.totalMnt : null,
        createdAt: b.order.createdAt,
        updatedAt: b.paidAt ?? b.order.createdAt,
      };
    }),
  );

  const refundValues = built.flatMap((b, i) =>
    b.refunded > 0
      ? [
          {
            orderId: orderRows[i].id,
            amountMnt: b.refunded,
            reason: b.order.status === "refunded" ? "Хэрэглэгчийн хүсэлтээр цуцалсан" : "Нэг барааг буцаасан",
            bankReference: `SEED-REF-${orderRows[i].id}`,
            createdBy: "seed",
            createdAt: b.order.updatedAt,
          },
        ]
      : [],
  );
  if (refundValues.length) await db.insert(s.refunds).values(refundValues);

  console.log(
    `Seeded ${catRows.length} categories, ${productRows.length} products, ${variantRows.length} variants, ${reviewValues.length} reviews, ` +
      `${orderRows.length} orders, ${refundValues.length} refunds` +
      (owner ? ` (${myOrders.length} for the owner account)` : ""),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
