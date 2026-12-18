import Image from "next/image";
import Link from "next/link";
import { StarIcon } from "lucide-react";
import { cn, formatPrice } from "@/lib/utils";
import { LOW_STOCK, stockNote, type Product } from "@/lib/catalog";
import { CompareToggle, WishlistButton } from "./product-actions";

/** `eager` for cards in the first visible row (they are often the LCP). */
export function ProductCard({ product, sizes = "(min-width: 1024px) 25vw, 50vw", eager }: { product: Product; sizes?: string; eager?: boolean }) {
  const badge = product.compareAtMnt ? "Хямдрал" : product.isNew ? "Шинэ" : null;
  return (
    <article className="group relative">
      <div className="relative aspect-4/5 overflow-hidden rounded-xl bg-muted">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes={sizes}
          loading={eager ? "eager" : undefined}
          className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
        />
        {badge && (
          <span className="absolute top-3 left-3 rounded-full bg-background/90 px-2.5 py-1 text-[0.65rem] font-medium tracking-wider uppercase">{badge}</span>
        )}
        <WishlistButton slug={product.slug} className="absolute top-3 right-3" />
        {/* Hover-reveal on pointer devices, always visible on touch */}
        <CompareToggle
          slug={product.slug}
          className="absolute bottom-3 left-3 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:aria-pressed:opacity-100"
        />
      </div>

      <div className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.7rem] tracking-wider text-muted-foreground uppercase">{product.categoryName}</p>
          <h3 className="mt-1 line-clamp-2 font-medium sm:truncate">
            {/* Stretched link: the whole card is clickable; the buttons sit above it (z-10). */}
            <Link href={`/products/${product.slug}`} className="after:absolute after:inset-0">
              {product.name}
            </Link>
          </h3>
        </div>
        <p className="mt-0.5 flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <StarIcon className="size-3.5 fill-caramel text-caramel" aria-hidden />
          <span className="sr-only">Үнэлгээ</span>
          {product.rating}
        </p>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{formatPrice(product.priceMnt)}</span>
          {product.compareAtMnt && <s className="text-muted-foreground">{formatPrice(product.compareAtMnt)}</s>}
        </p>
        {product.stock <= LOW_STOCK ? (
          <span className="shrink-0 text-xs text-caramel">{stockNote(product.stock)}</span>
        ) : (
          product.colors &&
          product.colors.length > 1 && (
            <span className="flex gap-1" aria-label={`${product.colors.length} өнгө`}>
              {product.colors.map((c) => (
                <span key={c.name} className="size-3 rounded-full ring-1 ring-border" style={{ background: c.hex }} />
              ))}
            </span>
          )
        )}
      </div>
    </article>
  );
}

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("flex gap-0.5", className)} role="img" aria-label={`5-аас ${rating} од`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} className={cn("size-3.5 text-caramel", i <= Math.round(rating) ? "fill-caramel" : "fill-transparent opacity-40")} />
      ))}
    </span>
  );
}
