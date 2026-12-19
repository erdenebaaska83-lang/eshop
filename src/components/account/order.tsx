import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { ReviewDialog } from "@/components/account/account-forms";
import { OrderStatusBadge } from "@/components/admin/status-badge";
import { buttonVariants } from "@/components/ui/button";
import type { Address } from "@/db/schema";
import type { CustomerOrder, CustomerOrderDetail } from "@/lib/catalog";
import { SHIPPING } from "@/lib/config";
import { cn, formatDate, formatPrice } from "@/lib/utils";

export { OrderStatusBadge };

/** Pending and still inside the 30-minute hold: the shopper can go back to the QPay page. */
export const canContinuePayment = (o: Pick<CustomerOrder, "status" | "holdExpiresAt">) =>
  o.status === "pending" && !!o.holdExpiresAt && new Date(o.holdExpiresAt).getTime() > Date.now();

export function ContinuePaymentButton({ order, className }: { order: CustomerOrder; className?: string }) {
  if (!canContinuePayment(order)) return null;
  return (
    <Link href={`/checkout/pay/${order.id}`} className={cn(buttonVariants({ size: "sm" }), "rounded-full px-4", className)}>
      Төлбөр үргэлжлүүлэх
    </Link>
  );
}

export function OrderCard({ order }: { order: CustomerOrder }) {
  const count = order.items.reduce((n, i) => n + i.qty, 0);
  return (
    <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-foreground/25 sm:flex-row sm:items-center sm:p-5">
      <Link href={`/account/orders/${order.id}`} className="group flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex -space-x-3">
          {order.items.slice(0, 3).map((item) => (
            <span key={item.id} className="relative size-16 overflow-hidden rounded-xl bg-muted ring-3 ring-card">
              <Image src={item.image} alt={item.name} fill sizes="64px" loading="eager" className="object-cover" />
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium">{order.number}</span>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDate(order.date)} · {count} ширхэг
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <span className="font-medium tabular-nums">{formatPrice(order.totalMnt)}</span>
          <span className="flex items-center gap-1 text-sm text-muted-foreground group-hover:text-foreground">
            Дэлгэрэнгүй
            <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
      <ContinuePaymentButton order={order} className="self-start sm:self-center" />
    </div>
  );
}

export function OrderItems({ order }: { order: CustomerOrder | CustomerOrderDetail }) {
  const detail = "reviewable" in order ? order : undefined;
  return (
    <ul className="divide-y">
      {order.items.map((item) => {
        const canReview = !!item.productId && !!detail?.reviewable.includes(item.productId);
        return (
          <li key={item.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
            <Link href={item.slug ? `/products/${item.slug}` : "#"} className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
              <Image src={item.image} alt={item.name} fill sizes="80px" loading="eager" className="object-cover" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
              <div className="min-w-0">
                {item.slug ? (
                  <Link href={`/products/${item.slug}`} className="font-medium hover:underline">
                    {item.name}
                  </Link>
                ) : (
                  <span className="font-medium">{item.name}</span>
                )}
                <p className="text-sm text-muted-foreground">{[item.options, `${item.qty} ширхэг`].filter(Boolean).join(" · ")}</p>
                {canReview && (
                  <div className="mt-3">
                    <ReviewDialog product={{ productId: item.productId!, name: item.name, image: item.image }} existing={detail!.reviews[item.productId!]} />
                  </div>
                )}
              </div>
              <span className="text-sm font-medium tabular-nums sm:text-base">{formatPrice(item.unitPriceMnt * item.qty)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function OrderTotals({ order }: { order: CustomerOrder }) {
  const rows: [string, string][] = [
    ["Барааны дүн", formatPrice(order.subtotalMnt)],
    [SHIPPING[order.shippingMethod].label,order.shippingMnt ? formatPrice(order.shippingMnt) : "Үнэгүй"],
  ];
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t pt-3 text-base font-medium">
        <dt>Нийт (НӨАТ орсон)</dt>
        <dd className="tabular-nums">{formatPrice(order.totalMnt)}</dd>
      </div>
      {order.refundedMnt > 0 && (
        <>
          <div className="flex justify-between gap-4 text-destructive">
            <dt>Буцаасан</dt>
            <dd className="tabular-nums">−{formatPrice(order.refundedMnt)}</dd>
          </div>
          <div className="flex justify-between gap-4 font-medium">
            <dt>Цэвэр төлсөн</dt>
            <dd className="tabular-nums">{formatPrice(order.totalMnt - order.refundedMnt)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}

export function AddressLines({ address }: { address: Address }) {
  return (
    <address className="text-sm leading-6 text-muted-foreground not-italic">
      {address.city}, {address.district} дүүрэг, {address.khoroo}
      <br />
      {address.line1}
      {address.phone && (
        <>
          <br />
          Утас: {address.phone}
        </>
      )}
    </address>
  );
}
