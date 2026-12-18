"use client";

import Image from "next/image";
import Link from "next/link";
import Form from "next/form";
import { useId, useState } from "react";
import { ArrowRightIcon, CameraIcon, SearchIcon, SparklesIcon } from "lucide-react";
import { searchProducts } from "@/lib/catalog";
import { GIFT_THRESHOLD_MNT } from "@/lib/config";
import { buttonVariants } from "@/components/ui/button";
import { cn, formatPrice } from "@/lib/utils";
import { useCatalog, useStore } from "./store";

const POPULAR = ["Дэнлүү", "Мериносын", "Ваар", "Ноолуур", "Буклэ"];

const row = "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm outline-none data-active:bg-muted hover:bg-muted";

/**
 * Header search with live suggestions (combobox pattern). `inline` renders the panel in flow,
 * for the mobile search sheet. Submitting goes to /products?q=…
 */
export function SearchBox({ inline, autoFocus, onDone, className }: { inline?: boolean; autoFocus?: boolean; onDone?: () => void; className?: string }) {
  const id = useId();
  const { setChatOpen } = useStore();
  const { products, categories } = useCatalog();
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);

  const term = q.trim();
  const productHits = term ? searchProducts(term, products).slice(0, 5) : [];
  const categoryHits = term ? categories.filter((c) => c.name.toLowerCase().includes(term.toLowerCase())) : [];
  const count = term ? productHits.length + categoryHits.length + 1 : POPULAR.length + 2;
  const open = inline || focused;

  const done = () => {
    setFocused(false);
    setActive(-1);
    (document.activeElement as HTMLElement | null)?.blur();
    onDone?.();
  };

  // Options are numbered in render order; keyboard selection clicks the active one.
  let n = 0;
  const option = () => {
    const i = n++;
    return {
      id: `${id}-${i}`,
      role: "option",
      "aria-selected": active === i,
      "data-active": active === i ? "" : undefined,
      onMouseEnter: () => setActive(i),
    } as const;
  };

  return (
    <div className={cn("relative", className)} onFocus={() => setFocused(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}>
      <Form
        action="/products"
        onSubmit={done}
        className="flex h-10 items-center gap-2 rounded-full border bg-card pr-1 pl-4 text-sm focus-within:ring-3 focus-within:ring-ring/30"
      >
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <input
          name="q"
          type="search"
          value={q}
          maxLength={100}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Дэнлүү, сүлжмэл, ваар…"
          aria-label="Бараа хайх"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value);
            setFocused(true);
            setActive(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const delta = e.key === "ArrowDown" ? 1 : -1;
              setActive((a) => ((a + 1 + delta + count + 1) % (count + 1)) - 1); // cycles through -1 (the input)
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              document.getElementById(`${id}-${active}`)?.click();
            } else if (e.key === "Escape") {
              setFocused(false);
            }
          }}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        <Link href="/search/visual" onClick={done} aria-label="Зургаар хайх" className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "rounded-full")}>
          <CameraIcon />
        </Link>
      </Form>

      {open && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label="Хайлтын санал"
          className={cn(
            "space-y-4 p-2",
            !inline && "absolute top-full right-0 z-50 mt-2 w-[26rem] rounded-2xl border bg-popover shadow-xl shadow-foreground/5",
            inline && "mt-4 px-0",
          )}
        >
          {term ? (
            <>
              {productHits.length > 0 ? (
                <div>
                  <p className="px-2.5 pt-1 pb-2 text-[0.7rem] tracking-wider text-muted-foreground uppercase">Бараа</p>
                  {productHits.map((p) => (
                    <Link key={p.slug} href={`/products/${p.slug}`} onClick={done} className={row} {...option()}>
                      <Image src={p.image} alt="" width={40} height={50} className="h-12.5 w-10 rounded-md bg-muted object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="block text-xs text-muted-foreground">{p.categoryName}</span>
                      </span>
                      <span className="text-sm whitespace-nowrap">{formatPrice(p.priceMnt)}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="px-2.5 py-3 text-sm">
                  <p className="font-medium">“{term}”-д тохирох бараа алга</p>
                  <p className="mt-1 text-muted-foreground">Илүү ерөнхий үг оролдох эсвэл хайж буй зүйлээ стилистэд тайлбарлаарай.</p>
                </div>
              )}
              {categoryHits.length > 0 && (
                <div>
                  <p className="px-2.5 pb-2 text-[0.7rem] tracking-wider text-muted-foreground uppercase">Ангилал</p>
                  {categoryHits.map((c) => (
                    <Link key={c.slug} href={`/categories/${c.slug}`} onClick={done} className={row} {...option()}>
                      {c.name}
                      <ArrowRightIcon className="ml-auto size-4 text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              )}
              <Link href={`/products?q=${encodeURIComponent(term)}`} onClick={done} className={cn(row, "border-t pt-3 font-medium")} {...option()}>
                “{term}”-ийн бүх илэрцийг харах
                <ArrowRightIcon className="ml-auto size-4" />
              </Link>
            </>
          ) : (
            <>
              <div>
                <p className="px-2.5 pt-1 pb-2 text-[0.7rem] tracking-wider text-muted-foreground uppercase">Түгээмэл хайлт</p>
                <div className="flex flex-wrap gap-2 px-2.5">
                  {POPULAR.map((p) => (
                    <Link
                      key={p}
                      href={`/products?q=${encodeURIComponent(p)}`}
                      onClick={done}
                      className="rounded-full border px-3 py-1.5 text-xs outline-none hover:bg-muted data-active:bg-muted"
                      {...option()}
                    >
                      {p}
                    </Link>
                  ))}
                </div>
              </div>
              <div className="border-t pt-2">
                <Link href="/search/visual" onClick={done} className={row} {...option()}>
                  <span className="grid size-9 place-items-center rounded-full bg-secondary">
                    <CameraIcon className="size-4" />
                  </span>
                  <span>
                    <span className="block font-medium">Зургаар хайх</span>
                    <span className="block text-xs text-muted-foreground">Өрөөний эсвэл таалагдсан зүйлийнхээ зургийг оруулаарай</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    done();
                    setChatOpen(true);
                  }}
                  className={row}
                  {...option()}
                >
                  <span className="grid size-9 place-items-center rounded-full bg-secondary">
                    <SparklesIcon className="size-4" />
                  </span>
                  <span>
                    <span className="block font-medium">AI стилистээс асуух</span>
                    <span className="block text-xs text-muted-foreground">“Эгчдээ {formatPrice(GIFT_THRESHOLD_MNT)}-өөс доош дулаахан бэлэг”</span>
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
