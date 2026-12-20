import type { MetadataRoute } from "next";
import { getCatalog } from "@/server/catalog";

const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

// Public pages only: account, checkout, cart and admin are private (see robots.ts).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, categories } = await getCatalog();
  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/products`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/categories/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({ url: `${base}/products/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...["terms", "privacy", "shipping-returns"].map((slug) => ({ url: `${base}/legal/${slug}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
