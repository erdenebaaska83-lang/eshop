import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function OrderNotFound() {
  return (
    <div className="rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
      <h1 className="font-heading text-3xl font-medium">Захиалга олдсонгүй</h1>
      <p className="mt-2 text-sm text-muted-foreground">Энэ захиалга өөр бүртгэлд хамаарах эсвэл холбоос буруу байж магадгүй.</p>
      <Link href="/account/orders" className={cn(buttonVariants(), "mt-6 h-12 rounded-full px-7")}>
        Миний захиалгууд
      </Link>
    </div>
  );
}
