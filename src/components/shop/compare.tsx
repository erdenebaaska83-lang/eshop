"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckIcon, SparklesIcon, StarIcon, XIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { LOW_STOCK, stockNote, type Product } from "@/lib/catalog";
import { cn, formatPrice } from "@/lib/utils";
import { ProductCard } from "./product-card";
import { MAX_COMPARE, useCatalog, useStore } from "./store";

function useCompared() {
  const { compare, catalog } = useStore();
  return compare.map(catalog.getProduct).filter((p): p is Product => !!p);
}

/** Floating bar while 1+ pieces are queued for comparison. */
export function CompareTray() {
  const { toggleCompare, clearCompare } = useStore();
  const items = useCompared();
  const pathname = usePathname();
  if (!items.length || pathname === "/compare") return null;

  return (
    <div className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border bg-background/95 p-2.5 pl-3 shadow-xl shadow-foreground/10 backdrop-blur sm:bottom-6">
      <ul className="flex gap-2">
        {Array.from({ length: MAX_COMPARE }, (_, i) => items[i]).map((p, i) =>
          p ? (
            <li key={p.slug} className="group relative size-11 overflow-hidden rounded-lg bg-muted">
              <Image src={p.image} alt={p.name} fill sizes="44px" className="object-cover" />
              <button
                type="button"
                onClick={() => toggleCompare(p.slug)}
                aria-label={`${p.name}-г харьцуулалтаас хасах`}
                className="absolute inset-0 grid place-items-center bg-foreground/50 text-background opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              >
                <XIcon className="size-4" />
              </button>
            </li>
          ) : (
            <li key={i} className="hidden size-11 rounded-lg border border-dashed sm:block" />
          ),
        )}
      </ul>
      <p className="hidden text-xs text-muted-foreground sm:block">
        {items.length} / {MAX_COMPARE}
      </p>
      <Button variant="ghost" size="sm" className="ml-auto" onClick={clearCompare}>
        Цэвэрлэх
      </Button>
      <Link
        href="/compare"
        aria-disabled={items.length < 2}
        className={cn(buttonVariants({ size: "lg" }), "h-10 rounded-full px-5", items.length < 2 && "pointer-events-none opacity-50")}
      >
        Харьцуулах{items.length > 1 && ` (${items.length})`}
      </Link>
    </div>
  );
}

// Sample verdict derived from the data on the client (no AI call yet; labelled as a sample in the UI).
function verdict(items: Product[]) {
  const cheapest = items.reduce((a, b) => (b.priceMnt < a.priceMnt ? b : a));
  const loved = items.reduce((a, b) => (b.rating > a.rating || (b.rating === a.rating && b.reviewCount > a.reviewCount) ? b : a));
  return [
    { label: "Үнэ цэнээрээ", product: cheapest, why: `Хамгийн хямд нь ${formatPrice(cheapest.priceMnt)}, үнэлгээ ${cheapest.rating}★.` },
    { label: "Хамгийн их таалагдсан", product: loved, why: `${loved.reviewCount} сэтгэгдэлд ${loved.rating}★. Худалдан авагчид өнгөлгөө, чанарыг нь онцолсон.` },
  ];
}

export function CompareView() {
  const { toggleCompare, clearCompare, addToCart } = useStore();
  const items = useCompared();
  const { products } = useCatalog();

  if (items.length === 0) {
    return (
      <div className="space-y-12">
        <div className="rounded-2xl border border-dashed px-6 py-14 text-center">
          <p className="font-heading text-2xl">Харьцуулах бараа алга</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {MAX_COMPARE} хүртэлх бараан дээр “Харьцуулах” дарвал бид тэдгээрийг зэрэгцүүлж, ялгааг нь товч дүгнэж харуулна.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {products.slice(0, 8).map((p, i) => (
            <ProductCard key={p.slug} product={p} eager={i < 4} />
          ))}
        </div>
      </div>
    );
  }

  const specLabels = [...new Set(items.flatMap((p) => p.specs.map(([label]) => label)))];
  const rows: [string, (p: Product) => React.ReactNode][] = [
    [
      "Үнэ",
      (p) => (
        <span className="font-semibold">
          {formatPrice(p.priceMnt)} {p.compareAtMnt && <s className="font-normal text-muted-foreground">{formatPrice(p.compareAtMnt)}</s>}
        </span>
      ),
    ],
    [
      "Үнэлгээ",
      (p) => (
        <span className="flex items-center gap-1">
          <StarIcon className="size-3.5 fill-caramel text-caramel" /> {p.rating} <span className="text-muted-foreground">({p.reviewCount})</span>
        </span>
      ),
    ],
    ["Ангилал", (p) => p.categoryName],
    ["Нөөц", (p) => (p.stock <= LOW_STOCK ? <span className="text-caramel">{stockNote(p.stock)}</span> : "Бэлэн байгаа")],
    ["Өнгө", (p) => p.colors?.map((c) => c.name).join(", ") ?? "—"],
    ["Хэмжээ", (p) => p.sizes?.join(" · ") ?? "Нэг хэмжээ"],
    ...specLabels.map((label): [string, (p: Product) => React.ReactNode] => [label, (p) => p.specs.find(([l]) => l === label)?.[1] ?? "—"]),
    [
      "Онцлог",
      (p) => (
        <ul className="space-y-1.5">
          {p.highlights.map((h) => (
            <li key={h} className="flex gap-2">
              <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-caramel" /> {h}
            </li>
          ))}
        </ul>
      ),
    ],
  ];

  return (
    <div className="space-y-10">
      {items.length > 1 && (
        <section className="rounded-2xl bg-secondary p-6 sm:p-8">
          <p className="flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
            <SparklesIcon className="size-4 text-caramel" /> Товч дүгнэлт
            <span className="rounded-full bg-background px-2 py-0.5 text-[0.65rem] tracking-normal normal-case">жишээ</span>
          </p>
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            {verdict(items).map((v) => (
              <div key={v.label}>
                <p className="text-xs text-muted-foreground">{v.label}</p>
                <p className="mt-1 font-heading text-xl">{v.product.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{v.why}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-xs text-muted-foreground">Барааны мэдээлэл, үнэлгээнээс автоматаар гаргасан жишээ дүгнэлт. Хэмжээг худалдан авахаасаа өмнө дахин шалгаарай.</p>
        </section>
      )}

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[40rem] table-fixed border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-32 sm:w-40">
                <Button variant="ghost" size="sm" onClick={clearCompare} className="text-muted-foreground">
                  Бүгдийг цэвэрлэх
                </Button>
              </th>
              {items.map((p) => (
                <th key={p.slug} className="p-2 text-left align-top font-normal">
                  <div className="relative aspect-4/5 overflow-hidden rounded-xl bg-muted">
                    <Image src={p.image} alt={p.name} fill sizes="250px" className="object-cover" />
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      className="absolute top-2 right-2 rounded-full bg-background/90"
                      aria-label={`${p.name}-г хасах`}
                      onClick={() => toggleCompare(p.slug)}
                    >
                      <XIcon />
                    </Button>
                  </div>
                  <Link href={`/products/${p.slug}`} className="mt-3 block font-heading text-lg leading-snug hover:underline">
                    {p.name}
                  </Link>
                  {p.sizes || (p.colors?.length ?? 0) > 1 ? (
                    <Link href={`/products/${p.slug}`} className={cn(buttonVariants({ variant: "outline" }), "mt-3 h-9 w-full rounded-full")}>
                      Сонголт хийх
                    </Link>
                  ) : (
                    <Button className="mt-3 h-9 w-full rounded-full" disabled={p.stock === 0} onClick={() => addToCart({ slug: p.slug, color: p.colors?.[0]?.name, qty: 1 })}>
                      {p.stock === 0 ? "Дууссан" : "Сагсанд нэмэх"}
                    </Button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label} className="border-t">
                <th scope="row" className="py-4 pr-4 text-left align-top text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  {label}
                </th>
                {items.map((p) => (
                  <td key={p.slug} className="p-2 py-4 align-top">
                    {cell(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {items.length < MAX_COMPARE && (
        <p className="text-sm text-muted-foreground">
          Дэлгүүрээс дахиад {MAX_COMPARE - items.length} хүртэл бараа{" "}
          <Link href="/products" className="text-foreground underline underline-offset-4">
            нэмэх
          </Link>
          .
        </p>
      )}
    </div>
  );
}
