import { sql, type SQL } from "drizzle-orm";
import {
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Money is whole tögrög (integer MNT) everywhere; sum with ::bigint in SQL.
// No relative/alias imports here: scripts/seed.ts runs this file with plain Node.

// Neon Auth owns this table (managed Better Auth). Declared only so app tables can reference it; drizzle.config.ts
// limits migrations to the public schema, so we never create or alter it.
export const authUsers = pgSchema("neon_auth").table("user", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role"),
});

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled", "refunded", "partially_refunded"] as const;
export const PAYMENT_STATUSES = ["creating", "open", "paid", "expired", "create_failed", "amount_mismatch", "paid_needs_refund"] as const;
export const PAYMENT_EVENT_SOURCES = ["callback", "poll", "cron", "system"] as const;
export const EBARIMT_STATUSES = ["pending", "issued", "unknown", "failed", "returned"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PaymentEventSource = (typeof PAYMENT_EVENT_SOURCES)[number];
export type EbarimtStatus = (typeof EBARIMT_STATUSES)[number];
export type ShippingMethod = "standard" | "express";
export type EbarimtType = "citizen" | "org";
export type Color = { name: string; hex: string; image?: string };
/** Mongolian address: аймаг/хот, дүүрэг/сум, хороо/баг, дэлгэрэнгүй. v1 ships within Ulaanbaatar only. */
export type Address = { name: string; phone: string; city: string; district: string; khoroo: string; line1: string };
export type BankLink = { name: string; logo: string; link: string };

/** Literal SQL list for CHECK constraints built from our own constant arrays (never user input). */
const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));

export const categories = pgTable("categories", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull(),
  position: integer("position").notNull().default(0),
});

export const products = pgTable(
  "products",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    highlights: text("highlights").array().notNull().default(sql`'{}'`),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    brand: text("brand").notNull().default(""),
    tags: text("tags").array().notNull().default(sql`'{}'`),
    specs: jsonb("specs").$type<[string, string][]>().notNull().default([]),
    colors: jsonb("colors").$type<Color[]>().notNull().default([]),
    status: text("status").$type<ProductStatus>().notNull().default("draft"),
    position: integer("position").notNull().default(0),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    // 'simple' config: Mongolian has no Postgres stemmer; pg_trgm on name covers partial/typo matches.
    searchTsv: tsvector("search_tsv")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(to_tsvector('simple', ${products.name}), 'A') || setweight(to_tsvector('simple', ${products.brand}), 'C') || setweight(to_tsvector('simple', ${products.description}), 'B')`,
      ),
    ...timestamps,
  },
  (t) => [
    index("products_search_idx").using("gin", t.searchTsv),
    index("products_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
    index("products_category_idx").on(t.categoryId),
    check("products_status_check", sql`${t.status} in (${inList(PRODUCT_STATUSES)})`),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    color: text("color"),
    size: text("size"),
    priceMnt: integer("price_mnt").notNull(),
    compareAtMnt: integer("compare_at_mnt"),
    stock: integer("stock").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    index("variants_product_idx").on(t.productId),
    // A product can't have two variants with the same color+size (NULLs compare equal).
    unique("variants_product_options_unique").on(t.productId, t.color, t.size).nullsNotDistinct(),
    check("variants_stock_check", sql`${t.stock} >= 0`),
    check("variants_price_check", sql`${t.priceMnt} >= 0`),
  ],
);

export const productMedia = pgTable(
  "product_media",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    type: text("type").$type<"image" | "video">().notNull().default("image"),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("media_product_idx").on(t.productId), check("media_type_check", sql`${t.type} in ('image', 'video')`)],
);

// A guest cart has no user and is found through the httpOnly cart_id cookie.
export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .unique()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: integer("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.variantId] }), check("cart_items_qty_check", sql`${t.qty} > 0 and ${t.qty} <= 99`)],
);

export const wishlistItems = pgTable(
  "wishlist_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

// The customer-facing number is `ORD-<id>`; ids start at 1001.
export const orders = pgTable(
  "orders",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity({ startWith: 1001 }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    phone: text("phone"),
    status: text("status").$type<OrderStatus>().notNull().default("pending"),
    subtotalMnt: integer("subtotal_mnt").notNull(),
    shippingMnt: integer("shipping_mnt").notNull().default(0),
    taxMnt: integer("tax_mnt").notNull().default(0), // VAT is included in prices; always 0 (shown on the eBarimt receipt)
    discountMnt: integer("discount_mnt").notNull().default(0), // no promo codes in v1
    totalMnt: integer("total_mnt").notNull(),
    refundedMnt: integer("refunded_mnt").notNull().default(0),
    currency: text("currency").notNull().default("mnt"),
    shippingAddress: jsonb("shipping_address").$type<Address>(),
    shippingMethod: text("shipping_method").$type<ShippingMethod>().notNull().default("standard"),
    paymentMethod: text("payment_method"),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    /** sha256 of the cart lines + shipping method; reuse an unexpired pending order for the same cart. */
    cartHash: text("cart_hash"),
    /** Inventory is reserved until this time; null once paid or released. */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    ebarimtType: text("ebarimt_type").$type<EbarimtType>().notNull().default("citizen"),
    ebarimtRegNo: text("ebarimt_reg_no"), // 7-digit organization register number
    ebarimtConsumerNo: text("ebarimt_consumer_no"), // optional 8-digit citizen consumer number
    confirmationEmailSentAt: timestamp("confirmation_email_sent_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("orders_user_created_idx").on(t.userId, t.createdAt),
    index("orders_created_idx").on(t.createdAt),
    index("orders_pending_hold_idx").on(t.holdExpiresAt).where(sql`${t.status} = 'pending'`),
    check("orders_status_check", sql`${t.status} in (${inList(ORDER_STATUSES)})`),
    check("orders_shipping_method_check", sql`${t.shippingMethod} in ('standard', 'express')`),
    check("orders_ebarimt_type_check", sql`${t.ebarimtType} in ('citizen', 'org')`),
    check("orders_refunded_check", sql`${t.refundedMnt} >= 0 and ${t.refundedMnt} <= ${t.totalMnt}`),
    check("orders_total_check", sql`${t.totalMnt} >= 0`),
  ],
);

// Snapshot of what was bought, so later product edits never rewrite order history.
export const orderItems = pgTable(
  "order_items",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    sku: text("sku").notNull(),
    options: text("options"),
    imageUrl: text("image_url").notNull(),
    unitPriceMnt: integer("unit_price_mnt").notNull(),
    qty: integer("qty").notNull(),
    restockedQty: integer("restocked_qty").notNull().default(0),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    index("order_items_product_idx").on(t.productId),
    check("order_items_qty_check", sql`${t.qty} > 0 and ${t.restockedQty} >= 0 and ${t.restockedQty} <= ${t.qty}`),
  ],
);

// Drives the customer timeline and the admin activity log.
export const orderEvents = pgTable(
  "order_events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").$type<OrderStatus>().notNull(),
    note: text("note"),
    actor: text("actor").notNull().default("System"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId)],
);

// author_name is a display snapshot ("Анударь Б."); user_id is null for seeded reviews.
export const reviews = pgTable(
  "reviews",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("reviews_user_product_unique").on(t.userId, t.productId),
    index("reviews_product_idx").on(t.productId),
    check("reviews_rating_check", sql`${t.rating} between 1 and 5`),
  ],
);

// Free AI credits per Fingerprint visitor per day.
export const aiUsage = pgTable(
  "ai_usage",
  {
    visitorId: text("visitor_id").notNull(),
    feature: text("feature").notNull(),
    day: date("day").notNull().defaultNow(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.visitorId, t.feature, t.day] })],
);

/* ---------- Verify.MN (QPay + eBarimt) — replaces the repo's stripe_events ---------- */

// One row per QPay invoice attempt. The partial unique index allows only one live (creating|open) invoice per order.
export const payments = pgTable(
  "payments",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id),
    invoiceId: text("invoice_id").unique(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    /** Exact JSON sent to POST /qpay/invoices; retries must resend it byte-for-byte (same field order). */
    requestBody: text("request_body").notNull(),
    amountMnt: integer("amount_mnt").notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("creating"),
    qrText: text("qr_text"),
    qrImage: text("qr_image"),
    urls: jsonb("urls").$type<BankLink[]>(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paidAmountMnt: integer("paid_amount_mnt"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    error: text("error"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("payments_one_live_per_order").on(t.orderId).where(sql`${t.status} in ('creating', 'open')`),
    index("payments_order_idx").on(t.orderId),
    index("payments_open_idx").on(t.expiresAt).where(sql`${t.status} = 'open'`),
    check("payments_status_check", sql`${t.status} in (${inList(PAYMENT_STATUSES)})`),
    check("payments_amount_check", sql`${t.amountMnt} between 100 and 100000000`),
  ],
);

// Audit + failure log (callback, poll, cron). Shown on the admin dashboard when error is set.
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    invoiceId: text("invoice_id"),
    orderId: integer("order_id"),
    source: text("source").$type<PaymentEventSource>().notNull(),
    type: text("type").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
    error: text("error"),
  },
  (t) => [
    index("payment_events_invoice_idx").on(t.invoiceId),
    index("payment_events_errors_idx").on(t.processedAt).where(sql`${t.error} is not null`),
    check("payment_events_source_check", sql`${t.source} in (${inList(PAYMENT_EVENT_SOURCES)})`),
  ],
);

// Money is returned by the merchant's own bank transfer; this only records it (QPay/Verify.MN have no refund API).
export const refunds = pgTable(
  "refunds",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id),
    amountMnt: integer("amount_mnt").notNull(),
    reason: text("reason").notNull(),
    method: text("method").notNull().default("bank_transfer"),
    bankReference: text("bank_reference").notNull().unique(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("refunds_order_idx").on(t.orderId), check("refunds_amount_check", sql`${t.amountMnt} > 0`)],
);

// eBarimt receipts. lottery/qrData arrive only in the first response, so they are stored immediately.
// A partial refund cancels the receipt and issues a new one with seq + 1.
export const ebarimtReceipts = pgTable(
  "ebarimt_receipts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id),
    seq: integer("seq").notNull().default(1),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    ddtd: text("ddtd").unique(),
    status: text("status").$type<EbarimtStatus>().notNull().default("pending"),
    amountMnt: integer("amount_mnt").notNull(),
    vatMnt: integer("vat_mnt"),
    lottery: text("lottery"),
    qrData: text("qr_data"),
    attempts: integer("attempts").notNull().default(0),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    error: text("error"),
    ...timestamps,
  },
  (t) => [
    unique("ebarimt_order_seq_unique").on(t.orderId, t.seq),
    check("ebarimt_status_check", sql`${t.status} in (${inList(EBARIMT_STATUSES)})`),
  ],
);

/* ---------- Ops helpers (no durable queue in v1) ---------- */

// Fixed-window counters for the payment-create and status endpoints.
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

// Throttles urgent admin emails (e.g. INSUFFICIENT_BALANCE) to one per kind per hour.
export const adminAlerts = pgTable("admin_alerts", {
  kind: text("kind").primaryKey(),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }).notNull(),
  lastMessage: text("last_message"),
});
