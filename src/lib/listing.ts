// Pure listing logic (URL <-> filters, filtering, facets). No React, no database: unit-tested in tests/listing.test.ts.
import { PRICE_RANGES, type Category, type Product } from "@/lib/catalog";

export type SearchParams = Record<string, string | string[] | undefined>;

export type Filters = {
  q: string;
  categories: string[];
  price: string;
  colors: string[];
  sizes: string[];
  rating: number;
  inStock: boolean;
  sort: string;
  page: number;
};

export type Facets = {
  categories: { slug: string; name: string; count: number }[];
  colors: { name: string; hex: string }[];
  sizes: string[];
};

export const PAGE_SIZE = 9;
export const SORT_KEYS = ["featured", "newest", "price-asc", "price-desc", "rating"] as const;
const SIZE_ORDER = ["XS", "S", "M", "L", "XL"];
/** Query keys that are filters (cleared by "clear all"); q, sort and page are not. */
export const FILTER_KEYS = ["category", "price", "color", "size", "rating", "inStock"] as const;

const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const one = (v: string | string[] | undefined) => list(v)[0] ?? "";
const capped = (xs: string[]) => [...new Set(xs.map((x) => x.slice(0, 100)))].slice(0, 20);

/** Untrusted query string -> filters. Unknown values are dropped rather than trusted. */
export function parseFilters(sp: SearchParams): Filters {
  const price = one(sp.price);
  const sort = one(sp.sort);
  const rating = Number(one(sp.rating));
  const page = Number(one(sp.page));
  return {
    q: one(sp.q).trim().slice(0, 100),
    categories: capped(list(sp.category)),
    price: PRICE_RANGES.some(([v]) => v === price) ? price : "",
    colors: capped(list(sp.color)),
    sizes: capped(list(sp.size)),
    rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : 0,
    inStock: one(sp.inStock) === "1",
    sort: (SORT_KEYS as readonly string[]).includes(sort) ? sort : "featured",
    page: Number.isInteger(page) && page > 1 ? Math.min(page, 1000) : 1,
  };
}

/** Filters -> query string, in the same shape the filter form submits (used for links and the round-trip test). */
export function filtersToParams(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.sort !== "featured") p.set("sort", f.sort);
  for (const c of f.categories) p.append("category", c);
  if (f.price) p.set("price", f.price);
  for (const c of f.colors) p.append("color", c);
  for (const s of f.sizes) p.append("size", s);
  if (f.rating) p.set("rating", String(f.rating));
  if (f.inStock) p.set("inStock", "1");
  if (f.page > 1) p.set("page", String(f.page));
  return p;
}

export function applyFilters(f: Filters, pool: Product[]) {
  let r = pool;
  if (f.categories.length) r = r.filter((p) => f.categories.includes(p.category));
  if (f.price) {
    const [min, max] = f.price.split("-").map(Number);
    r = r.filter((p) => p.priceMnt >= min && (!max || p.priceMnt < max));
  }
  if (f.colors.length) r = r.filter((p) => p.colors?.some((c) => f.colors.includes(c.name)));
  if (f.sizes.length) r = r.filter((p) => p.sizes?.some((s) => f.sizes.includes(s) && !p.soldOutSizes?.includes(s)));
  if (f.rating) r = r.filter((p) => p.rating >= f.rating);
  if (f.inStock) r = r.filter((p) => p.stock > 0);

  const sorted = [...r];
  if (f.sort === "newest") sorted.sort((a, b) => Number(!!b.isNew) - Number(!!a.isNew));
  if (f.sort === "price-asc") sorted.sort((a, b) => a.priceMnt - b.priceMnt);
  if (f.sort === "price-desc") sorted.sort((a, b) => b.priceMnt - a.priceMnt);
  if (f.sort === "rating") sorted.sort((a, b) => b.rating - a.rating);
  return sorted;
}

export function facetsFor(pool: Product[], categories: Category[]): Facets {
  const colors = new Map(pool.flatMap((p) => p.colors ?? []).map((c) => [c.name, { name: c.name, hex: c.hex }]));
  const sizes = new Set(pool.flatMap((p) => p.sizes ?? []));
  return {
    categories: categories.map((c) => ({ slug: c.slug, name: c.name, count: pool.filter((p) => p.category === c.slug).length })),
    colors: [...colors.values()],
    sizes: SIZE_ORDER.filter((s) => sizes.has(s)),
  };
}

/**
 * Prefix tsquery for Postgres' 'simple' config: "Ноолуур малгай" -> "ноолуур:* & малгай:*".
 * Only letters and digits survive, so user input can never inject tsquery operators. Null when nothing is left.
 */
export function prefixTsquery(q: string): string | null {
  const words = q.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0, 8) ?? [];
  return words.length ? words.map((w) => `${w}:*`).join(" & ") : null;
}

export function paginate<T>(results: T[], page: number) {
  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  return { pages, page: current, shown: results.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) };
}
