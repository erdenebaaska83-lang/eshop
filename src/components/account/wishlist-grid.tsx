"use client";

import Link from "next/link";
import { HeartIcon } from "lucide-react";
import { ProductCard } from "@/components/shop/product-card";
import { useStore } from "@/components/shop/store";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { variantOf, type Product } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export function WishlistGrid() {
  const { wishlist, addToCart, catalog, ready } = useStore();
  const items = wishlist.map(catalog.getProduct).filter((p): p is Product => !!p);
  if (!ready) return <Skeleton className="h-96 rounded-2xl" />;

  if (!items.length)
    return (
      <div className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-secondary">
          <HeartIcon className="size-6 text-caramel" />
        </span>
        <h2 className="mt-5 font-heading text-2xl font-medium">Хадгалсан зүйл алга</h2>
        <p className="mt-2 text-sm text-muted-foreground">Таалагдсан бараан дээрх зүрхийг дарвал энд хадгалагдаж, нэвтэрсэн бүх төхөөрөмж дээр тань харагдана.</p>
        <Link href="/products" className={cn(buttonVariants(), "mt-6 h-12 rounded-full px-7")}>
          Бараа үзэх
        </Link>
      </div>
    );

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
      {items.map((p, i) => {
        const color = p.colors?.[0]?.name;
        // First size still in stock for the default color (a one-tap add can't ask which size).
        const size = p.sizes?.find((s) => (variantOf(p, { color, size: s })?.stock ?? 0) > 0);
        const soldOut = p.stock === 0 || (!!p.sizes && !size);
        return (
          <div key={p.slug} className="flex flex-col gap-3">
            <ProductCard product={p} eager={i < 4} />
            <Button variant="outline" className="mt-auto rounded-full" disabled={soldOut} onClick={() => addToCart({ slug: p.slug, color, size, qty: 1 })}>
              {soldOut ? "Дууссан" : "Сагсанд нэмэх"}
            </Button>
          </div>
        );
      })}
    </div>
  );
}
