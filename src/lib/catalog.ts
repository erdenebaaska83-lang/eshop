// Client-safe shapes, constants and helpers shared by the storefront, account and admin UIs.
// Money is whole tögrög (MNT integer). Data comes from src/server/*; nothing here touches the database.
import type { Address, Color, EbarimtStatus, EbarimtType, OrderStatus, PaymentStatus, ProductStatus, ShippingMethod } from "@/db/schema";
import { GIFT_THRESHOLD_MNT } from "@/lib/config";
import { formatPrice } from "@/lib/utils";

export type { Address, Color, EbarimtStatus, OrderStatus, PaymentStatus, ProductStatus };

export const LOW_STOCK = 5;

/** Listing price filter: [URL value "min-max" in tögrög, label]. Shared by the server listing and the client filter form. */
export const PRICE_RANGES = [
  [`0-${GIFT_THRESHOLD_MNT}`, `${formatPrice(GIFT_THRESHOLD_MNT)}-өөс доош`],
  [`${GIFT_THRESHOLD_MNT}-500000`, `${formatPrice(GIFT_THRESHOLD_MNT)} – ${formatPrice(500_000)}`],
  ["500000-1000000", `${formatPrice(500_000)} – ${formatPrice(1_000_000)}`],
  ["1000000-", `${formatPrice(1_000_000)}-өөс дээш`],
] as const;

/** URL of the "gifts under X" listing (header, footer, home promo). */
export const GIFTS_HREF = `/products?price=${PRICE_RANGES[0][0]}`;

export type Variant = {
  id: number;
  sku: string;
  color?: string;
  size?: string;
  priceMnt: number;
  compareAtMnt?: number;
  stock: number;
  lowStockThreshold: number;
};

export type Product = {
  id: number;
  slug: string;
  name: string;
  category: string; // category slug
  categoryName: string;
  priceMnt: number; // lowest variant price
  compareAtMnt?: number;
  rating: number;
  reviewCount: number;
  image: string;
  gallery: string[];
  video?: string;
  colors?: Color[];
  sizes?: string[];
  soldOutSizes?: string[];
  stock: number; // sum over variants; ≤ LOW_STOCK shows "Зөвхөн N үлдсэн"
  isNew?: boolean;
  description: string;
  highlights: string[];
  specs: [label: string, value: string][];
  variants: Variant[];
};

export type AdminProduct = Product & {
  /** Uploaded images only (gallery falls back to the category image when there are none). */
  images: string[];
  status: ProductStatus;
  updatedAt: string;
  brand: string;
  tags: string[];
  totalStock: number;
  seoTitle?: string;
  seoDescription?: string;
};

export type Category = { id: number; slug: string; name: string; image: string; blurb: string; count: number };
export type Catalog = { products: Product[]; categories: Category[] };

export type CartLine = { slug: string; color?: string; size?: string; qty: number };
export const lineKey = (l: Omit<CartLine, "qty">) => [l.slug, l.color, l.size].join("|");

/** Cart line limit, mirrored by the cart_items CHECK constraint. */
export const MAX_LINE_QTY = 99;

export const orderStatusLabel: Record<OrderStatus, string> = {
  pending: "Төлбөр хүлээгдэж буй",
  paid: "Төлөгдсөн",
  processing: "Бэлтгэгдэж буй",
  shipped: "Хүргэлтэнд гарсан",
  delivered: "Хүргэгдсэн",
  cancelled: "Цуцлагдсан",
  refunded: "Буцаагдсан",
  partially_refunded: "Хэсэгчлэн буцаагдсан",
};

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  creating: "Үүсгэж байна",
  open: "Төлбөр хүлээж буй",
  paid: "Төлөгдсөн",
  expired: "Хугацаа дууссан",
  create_failed: "Үүсгэж чадаагүй",
  amount_mismatch: "Дүн зөрсөн",
  paid_needs_refund: "Буцаалт шаардлагатай",
};

export const ebarimtStatusLabel: Record<EbarimtStatus, string> = {
  pending: "Олгож байна",
  issued: "Олгосон",
  unknown: "Үр дүн тодорхойгүй",
  failed: "Амжилтгүй",
  returned: "Буцаасан",
};

export type OrderItemView = {
  id: number;
  productId?: number; // null once the product is deleted
  slug: string;
  name: string;
  sku: string;
  image: string;
  options?: string;
  unitPriceMnt: number;
  qty: number;
  restockedQty: number;
};
export type OrderEventView = { status: OrderStatus; at: string; note?: string; actor: string };

export type AdminOrder = {
  id: number;
  number: string;
  date: string;
  status: OrderStatus;
  items: OrderItemView[];
  subtotalMnt: number;
  shippingMnt: number;
  totalMnt: number;
  refundedMnt: number;
  shippingMethod: ShippingMethod;
  carrier?: string;
  trackingNumber?: string;
  events: OrderEventView[];
  customer: { name: string; email: string; phone?: string };
  shippingAddress?: Address;
  payment: string;
  ebarimt: { type: EbarimtType; regNo?: string; consumerNo?: string };
};

export type PaymentView = { id: number; invoiceId?: string; status: PaymentStatus; amountMnt: number; paidAmountMnt?: number; paidAt?: string; createdAt: string; error?: string };
export type ReceiptView = { id: number; seq: number; status: EbarimtStatus; amountMnt: number; ddtd?: string; lottery?: string; issuedAt?: string; returnedAt?: string; error?: string };
export type RefundView = { id: number; amountMnt: number; bankReference: string; reason: string; createdBy: string; createdAt: string };
export type AdminOrderDetail = AdminOrder & { payments: PaymentView[]; receipts: ReceiptView[]; refunds: RefundView[] };

/** What a shopper sees of their own order (no admin actors, internal notes or payment internals). */
export type CustomerOrder = {
  id: number;
  number: string;
  date: string;
  status: OrderStatus;
  items: OrderItemView[];
  subtotalMnt: number;
  shippingMnt: number;
  totalMnt: number;
  refundedMnt: number;
  shippingMethod: ShippingMethod;
  driver?: { name: string; phone?: string };
  shippingAddress?: Address;
  /** Set while the order is pending: pay before this or the hold is released. */
  holdExpiresAt?: string;
  events: { status: OrderStatus; at: string }[];
};
/** The order card the stylist shows in chat; nothing internal. */
export type ChatOrder = Pick<CustomerOrder, "id" | "number" | "status" | "driver">;
export type MyReview = { rating: number; title: string; body: string };
export type CustomerOrderDetail = CustomerOrder & {
  receipt?: { ddtd?: string; lottery?: string; amountMnt: number; issuedAt?: string };
  /** Product ids in this order the shopper may review (delivered orders only; enforced again on submit). */
  reviewable: number[];
  reviews: Record<number, MyReview>;
};

export type InventoryRow = Variant & { productId: number; productSlug: string; productName: string; image: string };

/**
 * Admin activity log, newest first. Only what really happened: emails appear only from events recorded after Resend
 * accepted them (the repo invented an "email sent" row for every paid order).
 */
export function activityOf(o: AdminOrder) {
  const msg: Record<OrderStatus, string> = {
    pending: "Захиалга үүсч, төлбөр хүлээгдэж байна",
    paid: `${formatPrice(o.totalMnt)} төлбөр QPay-ээр баталгаажсан`,
    processing: "Бэлтгэж эхэлсэн",
    shipped: o.carrier ? `Хүргэлтэд гарсан · жолооч ${o.carrier}` : "Хүргэлтэд гарсан",
    delivered: "Хүргэгдсэн",
    cancelled: "Захиалга цуцлагдаж, нөөц сэргээгдсэн",
    refunded: "Бүтэн буцаалт бүртгэгдсэн",
    partially_refunded: "Хэсэгчилсэн буцаалт бүртгэгдсэн",
  };
  return o.events.map((e) => ({ at: e.at, title: orderStatusLabel[e.status], actor: e.actor, text: e.note ?? msg[e.status] })).reverse();
}

/** "Зөвхөн 3 үлдсэн" / "Дууссан" */
export const stockNote = (stock: number) => (stock === 0 ? "Дууссан" : `Зөвхөн ${stock} үлдсэн`);

/**
 * Instant client-side matching for the search box: every word must appear in name, category, description or a color.
 * Substring matching also covers Mongolian suffixes ("ноолуур" finds "ноолууран"), which Postgres 'simple' FTS cannot.
 */
export function searchProducts(q: string, pool: Product[]) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const inName = (p: Product) => words.filter((w) => p.name.toLowerCase().includes(w)).length;
  return pool
    .filter((p) => {
      const text = [p.name, p.categoryName, p.description, ...(p.colors?.map((c) => c.name) ?? [])].join(" ").toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => inName(b) - inName(a)); // name hits first
}

/** The variant a cart line points at (color/size are undefined for products without that option). */
export const variantOf = (p: Product, l: Omit<CartLine, "qty" | "slug">) =>
  p.variants.find((v) => v.color === l.color && v.size === l.size) ?? p.variants[0];
