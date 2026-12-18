import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { BadgeCheckIcon, SparklesIcon } from "lucide-react";
import { ProductHero } from "@/components/shop/product-detail";
import { ProductCard, Stars } from "@/components/shop/product-card";
import { SectionHeading } from "@/components/shop/section-heading";
import { getCatalog, getProduct, getProductReviews } from "@/server/catalog";
import { formatDate } from "@/lib/utils";

export async function generateStaticParams() {
  return (await getCatalog()).products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  return product ? { title: product.name, description: product.description, openGraph: { images: [product.image] } } : {};
}

// The params read sits inside <Suspense> so navigations stay instant; known slugs are prerendered anyway.
export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <Suspense fallback={<PdpSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

function PdpSkeleton() {
  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      <Skeleton className="aspect-4/5 rounded-2xl" />
      <div className="space-y-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-24" />
        <Skeleton className="h-12 rounded-full" />
      </div>
    </div>
  );
}

async function ProductContent({ params }: { params: PageProps<"/products/[slug]">["params"] }) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const [{ products }, { reviews, breakdown }] = await Promise.all([getCatalog(), getProductReviews(product.id)]);

  const related = [...products.filter((p) => p.category === product.category), ...products]
    .filter((p, i, all) => p.slug !== product.slug && all.indexOf(p) === i)
    .slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <nav aria-label="Замын мөр" className="mb-8 text-xs text-muted-foreground">
        <Link href="/products" className="hover:text-foreground">
          Дэлгүүр
        </Link>
        {" / "}
        <Link href={`/categories/${product.category}`} className="hover:text-foreground">
          {product.categoryName}
        </Link>
        {" / "}
        <span className="text-foreground">{product.name}</span>
      </nav>

      <ProductHero product={product} />

      <section id="reviews" className="mt-28 scroll-mt-28">
        <SectionHeading eyebrow="Сэтгэгдэл" title="Худалдан авагчид юу гэж байна" />
        <div className="mt-10 grid gap-12 lg:grid-cols-[20rem_1fr] lg:gap-20">
          <div className="space-y-8">
            <div>
              <p className="font-heading text-6xl">{product.rating}</p>
              <Stars rating={product.rating} className="mt-2 [&_svg]:size-4" />
              <p className="mt-2 text-sm text-muted-foreground">{product.reviewCount} сэтгэгдэлд үндэслэв</p>
            </div>
            <ul className="space-y-2 text-sm">
              {breakdown.map((pct, i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="w-3 text-muted-foreground">{5 - i}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                    <span className="block h-full rounded-full bg-caramel" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="w-9 text-right text-muted-foreground tabular-nums">{pct}%</span>
                </li>
              ))}
            </ul>
            <div className="rounded-2xl bg-secondary p-5">
              <p className="flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
                <SparklesIcon className="size-4 text-caramel" /> Сэтгэгдлийн товч
                <span className="rounded-full bg-background px-2 py-0.5 text-[0.65rem] tracking-normal normal-case">жишээ</span>
              </p>
              <p className="mt-3 text-sm leading-relaxed">
                Худалдан авагчид урлалын чанарыг нь байнга магтаж, бодит байдал дээр зурагнаасаа ч гоё гэжээ. Цөөн хэдэн хүн хүргэлт хүлээснээс арай удсан гэж дурджээ.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {["Чанартай материал", "Зурагтайгаа адил", "Сайн савласан", "Үнэ цэнэтэй"].map((t) => (
                  <span key={t} className="rounded-full bg-background px-2.5 py-1 text-xs">
                    {t}
                  </span>
                ))}
              </div>
              <p className="mt-4 text-[0.7rem] text-muted-foreground">Жишээ контент: AI товчлол хараахан холбогдоогүй</p>
            </div>
          </div>

          <ul className="divide-y border-y">
            {reviews.length === 0 && <li className="py-10 text-sm text-muted-foreground">Одоохондоо сэтгэгдэл алга. Захиалга хүргэгдсэний дараа худалдан авагч сэтгэгдэл бичих боломжтой.</li>}
            {reviews.map((r) => (
              <li key={r.id} className="grid gap-3 py-7 sm:grid-cols-[10rem_1fr] sm:gap-8">
                <div className="text-sm">
                  <p className="font-medium">{r.name}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <BadgeCheckIcon className="size-3.5" /> Худалдан авагч
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDate(r.date)}</p>
                </div>
                <div>
                  <Stars rating={r.rating} />
                  <p className="mt-3 font-medium">{r.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{r.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-28">
        <SectionHeading eyebrow="Танд таалагдаж магадгүй" title="Хамт сайхан зохицоно" href={`/categories/${product.category}`} cta={`Бусад ${product.categoryName.toLowerCase()}`} />
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {related.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}
