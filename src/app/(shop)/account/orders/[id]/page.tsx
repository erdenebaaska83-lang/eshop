import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMyOrder } from "@/server/orders";
import { formatPrice, orderNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Захиалга" };

// Phase 2 stub: proves ownership checks (someone else's order -> 404). Full timeline UI lands in phase 7.
export default async function OrderPage({ params }: PageProps<"/account/orders/[id]">) {
  const order = await getMyOrder((await params).id);
  if (!order) notFound();
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-4xl font-medium tracking-tight">{orderNumber(order.id)}</h1>
      <ul className="text-sm">
        {order.items.map((it) => (
          <li key={it.id}>
            {it.name} × {it.qty} — {formatPrice(it.unitPriceMnt * it.qty)}
          </li>
        ))}
      </ul>
      <p className="font-medium">Нийт: {formatPrice(order.totalMnt)}</p>
    </div>
  );
}
