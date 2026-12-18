import { describe, expect, it } from "vitest";
import { PRICE_RANGES, type Product } from "@/lib/catalog";
import { applyFilters, filtersToParams, paginate, parseFilters, prefixTsquery, type SearchParams } from "@/lib/listing";

// Phase 3 criterion: filter state lives in the URL, so a reload (or a shared link) restores it exactly.

const toSearchParams = (p: URLSearchParams): SearchParams => {
  const out: SearchParams = {};
  for (const key of new Set(p.keys())) {
    const all = p.getAll(key);
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
};

const product = (over: Partial<Product>): Product => ({
  id: 1,
  slug: "p",
  name: "P",
  category: "living",
  categoryName: "Тавилга",
  priceMnt: 100_000,
  rating: 4.6,
  reviewCount: 3,
  image: "/x.svg",
  gallery: ["/x.svg"],
  stock: 10,
  description: "",
  highlights: [],
  specs: [],
  variants: [],
  ...over,
});

describe("filters <-> URL", () => {
  it("round-trips every filter through the query string (reload restores state)", () => {
    const query = "q=ноолуур&sort=price-desc&category=knitwear&category=accessories&price=0-150000&color=Цөцгий&size=M&size=L&rating=4.5&inStock=1&page=2";
    const first = parseFilters(toSearchParams(new URLSearchParams(query)));
    expect(first).toEqual({
      q: "ноолуур",
      categories: ["knitwear", "accessories"],
      price: "0-150000",
      colors: ["Цөцгий"],
      sizes: ["M", "L"],
      rating: 4.5,
      inStock: true,
      sort: "price-desc",
      page: 2,
    });
    // Serialize and parse again, as a reload of the replaced URL would.
    const reloaded = parseFilters(toSearchParams(new URLSearchParams(filtersToParams(first).toString())));
    expect(reloaded).toEqual(first);
  });

  it("defaults to an empty, featured, first-page listing", () => {
    expect(parseFilters({})).toEqual({ q: "", categories: [], price: "", colors: [], sizes: [], rating: 0, inStock: false, sort: "featured", page: 1 });
    expect(filtersToParams(parseFilters({})).toString()).toBe("");
  });

  it("drops values it does not know instead of trusting them", () => {
    const f = parseFilters({ price: "0-999999999", sort: "drop table", rating: "9", page: "-3", inStock: "yes" });
    expect(f).toMatchObject({ price: "", sort: "featured", rating: 0, page: 1, inStock: false });
    expect(parseFilters({ page: "1.5" }).page).toBe(1);
    expect(parseFilters({ q: "x".repeat(500) }).q).toHaveLength(100);
  });

  it("price ranges are tögrög and every range is accepted", () => {
    for (const [value] of PRICE_RANGES) expect(parseFilters({ price: value }).price).toBe(value);
    const pool = [product({ slug: "a", priceMnt: 105_000 }), product({ slug: "b", priceMnt: 150_000 }), product({ slug: "c", priceMnt: 3_225_000 })];
    const slugs = (price: string) => applyFilters(parseFilters({ price }), pool).map((p) => p.slug);
    expect(slugs("0-150000")).toEqual(["a"]); // upper bound is exclusive
    expect(slugs("150000-500000")).toEqual(["b"]);
    expect(slugs("1000000-")).toEqual(["c"]);
  });

  it("paginates 9 per page and clamps an out-of-range page", () => {
    const items = Array.from({ length: 12 }, (_, i) => i);
    expect(paginate(items, 1)).toMatchObject({ pages: 2, page: 1, shown: items.slice(0, 9) });
    expect(paginate(items, 50)).toMatchObject({ pages: 2, page: 2, shown: [9, 10, 11] });
  });
});

describe("prefixTsquery", () => {
  it("builds a lowercase prefix query from Cyrillic words", () => {
    expect(prefixTsquery("Ноолуур  малгай")).toBe("ноолуур:* & малгай:*");
  });
  it("strips tsquery operators so input cannot inject syntax", () => {
    expect(prefixTsquery("a' | !b & (c):*")).toBe("a:* & b:* & c:*");
    expect(prefixTsquery("!!! ''")).toBeNull();
  });
});
