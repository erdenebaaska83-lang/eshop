// Client-safe shapes, constants and helpers shared by the storefront, account and admin UIs.
// Money is whole tögrög (MNT integer). Data comes from src/server/*; nothing here touches the database.
import type { Address, Color, OrderStatus, ProductStatus } from "@/db/schema";
import { GIFT_THRESHOLD_MNT } from "@/lib/config";
import { formatPrice } from "@/lib/utils";

export type { Address, Color, OrderStatus, ProductStatus };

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
