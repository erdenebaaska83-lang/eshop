import type { Metadata } from "next";
import { CartView } from "@/components/shop/cart";
import { ProductCard } from "@/components/shop/product-card";
import { SectionHeading } from "@/components/shop/section-heading";
import { getCatalog } from "@/server/catalog";

export const metadata: Metadata = { title: "Таны сагс" };

export default async function CartPage() {
  const { products } = await getCatalog();
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      <h1 className="mb-8 font-heading text-4xl tracking-tight sm:text-5xl">Таны сагс</h1>
      <CartView />
      <section className="mt-24">
        <SectionHeading eyebrow="Хамт зохицно" title="Иж бүрдлээ гүйцээгээрэй" href="/products" cta="Бүх бараа" />
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {products.slice(4, 8).map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}
