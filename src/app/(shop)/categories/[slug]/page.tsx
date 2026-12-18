import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";
import { getCatalog } from "@/server/catalog";

export async function generateStaticParams() {
  return (await getCatalog()).categories.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = (await getCatalog()).categories.find((c) => c.slug === slug);
  return { title: category?.name, description: category?.blurb };
}

export default function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-none" />}>
      <CategoryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CategoryContent({ params, searchParams }: Pick<PageProps<"/categories/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  const { categories } = await getCatalog();
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <Image src={category.image} alt="" fill preload sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-background/90 via-background/60 to-transparent" />
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
          <nav aria-label="Замын мөр" className="text-xs text-muted-foreground">
            <Link href="/products" className="hover:text-foreground">
              Дэлгүүр
            </Link>{" "}
            / <span className="text-foreground">{category.name}</span>
          </nav>
          <h1 className="mt-4 font-heading text-5xl tracking-tight md:text-6xl">{category.name}</h1>
          <p className="mt-4 max-w-md text-muted-foreground">{category.blurb}</p>
          <nav className="mt-8 flex flex-wrap gap-2" aria-label="Бусад ангилал">
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`/categories/${c.slug}`}
                aria-current={c.slug === slug ? "page" : undefined}
                className="rounded-full border bg-background/70 px-4 py-1.5 text-sm backdrop-blur transition-colors hover:bg-background aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background"
              >
                {c.name}
              </Link>
            ))}
          </nav>
        </div>
      </section>
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <Suspense fallback={<ListingSkeleton />}>
          <ProductListing searchParams={searchParams} category={slug} />
        </Suspense>
      </div>
    </>
  );
}
