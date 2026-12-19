import type { Metadata } from "next";
import Link from "next/link";
import { OrderCard } from "@/components/account/order";
import { SectionHeading } from "@/components/shop/section-heading";
import { getMyOrders } from "@/server/orders";

export const metadata: Metadata = { title: "Миний захиалгууд", robots: { index: false } };

export default async function OrdersPage() {
  const orders = await getMyOrders();
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <SectionHeading as="h1" eyebrow="Миний бүртгэл" title="Захиалгууд" />
        <p className="text-sm text-muted-foreground">{orders.length ? `${orders.length} захиалга, сүүлийнх нь эхэндээ.` : "Захиалга алга."}</p>
      </div>
      {orders.length === 0 && (
        <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
          Та одоогоор захиалга хийгээгүй байна.{" "}
          <Link href="/products" className="font-medium text-foreground underline underline-offset-4">
            Бараа үзэх
          </Link>
        </p>
      )}
      <div className="space-y-3">
        {orders.map((o) => (
          <OrderCard key={o.id} order={o} />
        ))}
      </div>
    </div>
  );
}
