import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PRICE_RANGES } from "@/lib/catalog";
import { applyFilters, facetsFor, FILTER_KEYS, paginate, parseFilters, type SearchParams } from "@/lib/listing";
import { getCatalog, searchCatalog } from "@/server/catalog";
import { cn } from "@/lib/utils";
import { FilterForm, MobileFilters, SortSelect } from "./filters";
import { ProductCard } from "./product-card";
import { AskStylistButton } from "./stylist-chat";

// Text search is Postgres full-text + trigram (searchCatalog); the facet filters run over the cached catalog.
// Filtering in JS over the whole catalog is fine for a small shop; move it into SQL past ~1k products.

/** Search results, "shop all" and category listings. Await inside <Suspense>: it reads searchParams. */
export async function ProductListing({ searchParams, category }: { searchParams: Promise<SearchParams>; category?: string }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const { products, categories } = await getCatalog();
  const matched = filters.q ? await searchCatalog(filters.q) : products;
  const pool = category ? matched.filter((p) => p.category === category) : matched;
  const results = applyFilters(filters, pool);
  const facets = facetsFor(pool, categories);
  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;
  const { pages, page, shown } = paginate(results, filters.page);

  const href = (mutate: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const x of v === undefined ? [] : Array.isArray(v) ? v : [v]) p.append(k, x);
    p.delete("page");
    mutate(p);
    return `?${p}`;
  };
  const chips = [
    ...filters.categories.map((v) => ({ label: categoryName(v), href: href((p) => p.delete("category", v)) })),
    ...(filters.price ? [{ label: PRICE_RANGES.find(([v]) => v === filters.price)?.[1] ?? filters.price, href: href((p) => p.delete("price")) }] : []),
    ...filters.colors.map((v) => ({ label: v, href: href((p) => p.delete("color", v)) })),
    ...filters.sizes.map((v) => ({ label: `Хэмжээ ${v}`, href: href((p) => p.delete("size", v)) })),
    ...(filters.rating ? [{ label: `${filters.rating}★-аас дээш`, href: href((p) => p.delete("rating")) }] : []),
    ...(filters.inStock ? [{ label: "Бэлэн байгаа", href: href((p) => p.delete("inStock")) }] : []),
  ];
  const form = <FilterForm filters={filters} facets={facets} fixedCategory={!!category} />;

  return (
    <>
      {!category && (
        <header className="mb-10 space-y-3">
          <p className="text-xs tracking-[0.25em] text-muted-foreground uppercase">{filters.q ? "Хайлт" : "Цуглуулга"}</p>
          <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">{filters.q ? <>“{filters.q}” хайлтын илэрц</> : "Бүх бараа"}</h1>
          {!filters.q && <p className="max-w-xl text-muted-foreground">Тавилга, гэрэлтүүлэг, керамик, сүлжмэл. Бидний таньдаг урчуудын удаан, нямбай бүтээл.</p>}
        </header>
      )}

      <div className="grid gap-10 lg:grid-cols-[14rem_1fr] lg:gap-12">
        <aside className="hidden lg:sticky lg:top-28 lg:block lg:self-start">{form}</aside>

        <div>
          <div className="flex items-center gap-3 border-b pb-4">
            <MobileFilters count={results.length} active={chips.length}>
              {form}
            </MobileFilters>
            <p className="hidden text-sm whitespace-nowrap text-muted-foreground sm:block">{results.length} бараа</p>
            <div className="ml-auto">
              <SortSelect value={filters.sort} />
            </div>
          </div>

          {chips.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {chips.map((c) => (
                <Link key={c.label} href={c.href} scroll={false} className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs hover:bg-muted">
                  <span className="sr-only">Шүүлтүүр хасах:</span>
                  {c.label}
                  <XIcon className="size-3" aria-hidden />
                </Link>
              ))}
              <Link href={href((p) => FILTER_KEYS.forEach((k) => p.delete(k)))} scroll={false} className="px-2 text-xs underline underline-offset-4">
                Бүгдийг арилгах
              </Link>
            </div>
          )}

          {shown.length > 0 ? (
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 xl:grid-cols-3">
              {shown.map((p, i) => (
                <ProductCard key={p.slug} product={p} eager={i < 3} sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 35vw, 50vw" />
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-dashed px-6 py-16 text-center">
              <p className="font-heading text-2xl">Одоогоор тохирох бараа алга</p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Шүүлтүүрээ багасгах эсвэл хайж буй зүйлээ AI стилистэд өөрийн үгээр хэлээрэй.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <AskStylistButton />
                <Link href={category ? `/categories/${category}` : "/products"} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-5")}>
                  Шүүлтүүр арилгах
                </Link>
              </div>
            </div>
          )}

          {pages > 1 && (
            <nav aria-label="Хуудаслалт" className="mt-14 flex items-center justify-center gap-1">
              <PageLink href={href((p) => p.set("page", String(page - 1)))} disabled={page === 1} label="Өмнөх хуудас">
                <ChevronLeftIcon />
              </PageLink>
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <PageLink key={n} href={href((p) => p.set("page", String(n)))} current={n === page} label={`${n}-р хуудас`}>
                  {n}
                </PageLink>
              ))}
              <PageLink href={href((p) => p.set("page", String(page + 1)))} disabled={page === pages} label="Дараах хуудас">
                <ChevronRightIcon />
              </PageLink>
            </nav>
          )}
        </div>
      </div>
    </>
  );
}

function PageLink({ href, current, disabled, label, children }: { href: string; current?: boolean; disabled?: boolean; label: string; children: React.ReactNode }) {
  const cls = cn(buttonVariants({ variant: current ? "default" : "ghost", size: "icon-lg" }), "rounded-full", disabled && "pointer-events-none opacity-40");
  return disabled ? (
    <span className={cls} aria-hidden>
      {children}
    </span>
  ) : (
    <Link href={href} aria-label={label} aria-current={current ? "page" : undefined} className={cls}>
      {children}
    </Link>
  );
}

export function ListingSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[14rem_1fr] lg:gap-12">
      <div className="hidden space-y-4 lg:block">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-10 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-3">
            <Skeleton className="aspect-4/5 rounded-xl" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
