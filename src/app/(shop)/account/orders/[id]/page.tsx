import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, CheckIcon, LifeBuoyIcon, ReceiptTextIcon } from "lucide-react";
import { AddressLines, canContinuePayment, ContinuePaymentButton, OrderItems, OrderStatusBadge, OrderTotals } from "@/components/account/order";
import { Skeleton } from "@/components/ui/skeleton";
import { orderStatusLabel, type CustomerOrderDetail, type OrderStatus } from "@/lib/catalog";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/config";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { getMyOrder } from "@/server/orders";

export async function generateMetadata({ params }: PageProps<"/account/orders/[id]">): Promise<Metadata> {
  return { title: `Захиалга ORD-${(await params).id}`, robots: { index: false } };
}

const STEPS: OrderStatus[] = ["paid", "processing", "shipped", "delivered"];

function Timeline({ order }: { order: CustomerOrderDetail }) {
  // Happy path shows all four steps (upcoming ones hollow); refunds/cancellations show what actually happened.
  const rows = STEPS.includes(order.status)
    ? STEPS.map((status) => ({ status, event: order.events.find((e) => e.status === status) }))
    : order.events.map((event) => ({ status: event.status, event }));

  return (
    <ol>
      {rows.map(({ status, event }, i) => {
        const bad = status === "refunded" || status === "cancelled";
        return (
          <li key={status} className="relative flex gap-4 pb-7 last:pb-0">
            {i < rows.length - 1 && <span className={cn("absolute top-7 bottom-1 left-3 w-px", rows[i + 1].event ? "bg-foreground/70" : "bg-border")} />}
            <span
              className={cn(
                "relative grid size-6 shrink-0 place-items-center rounded-full border",
                event ? "border-foreground bg-foreground text-background" : "bg-background",
                bad && "border-destructive bg-destructive",
              )}
            >
              {event && <CheckIcon className="size-3.5" strokeWidth={3} />}
            </span>
            <div className={cn("-mt-0.5 min-w-0", !event && "text-muted-foreground")}>
              <p className="font-medium">{orderStatusLabel[status]}</p>
              <p className="text-sm text-muted-foreground">{event ? formatDate(event.at) : "Хүлээгдэж буй"}</p>
              {status === "shipped" && event && order.driver && (
                <p className="mt-1 text-sm">
                  Жолооч {order.driver.name}
                  {order.driver.phone && (
                    <>
                      {" · "}
                      <a href={`tel:${order.driver.phone}`} className="font-medium underline underline-offset-4">
                        {order.driver.phone}
                      </a>
                    </>
                  )}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const card = "rounded-2xl border bg-card p-5 sm:p-6";
const cardTitle = "font-heading text-xl font-medium";

export default function OrderPage({ params }: PageProps<"/account/orders/[id]">) {
  return (
    <div className="space-y-4">
      <Link href="/account/orders" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" />
        Бүх захиалга
      </Link>
      {/* params is URL data: read it inside Suspense so the route's prefetch shell is shared across orders. */}
      <Suspense fallback={<OrderSkeleton />}>
        <OrderDetails params={params} />
      </Suspense>
    </div>
  );
}

function OrderSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-10 w-48" />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}

async function OrderDetails({ params }: { params: PageProps<"/account/orders/[id]">["params"] }) {
  const order = await getMyOrder((await params).id);
  if (!order) notFound();
  const payable = canContinuePayment(order);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-medium tracking-tight md:text-4xl">{order.number}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Захиалсан: {formatDate(order.date)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {payable && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            Төлбөр хүлээгдэж байна. Бараа таньд {formatDate(order.holdExpiresAt!, { time: true })} хүртэл хадгалагдана.
          </p>
          <ContinuePaymentButton order={order} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
        <div className="space-y-6">
          <section className={card}>
            <h2 className={cardTitle}>Бараа</h2>
            <div className="mt-5">
              <OrderItems order={order} />
            </div>
            {order.status === "delivered" && order.reviewable.length === 0 && order.items.length > 0 && (
              <p className="mt-4 text-xs text-muted-foreground">Энэ захиалгын бараа дэлгүүрээс хасагдсан тул сэтгэгдэл бичих боломжгүй.</p>
            )}
          </section>
          <section className={card}>
            <h2 className={cardTitle}>Дүн</h2>
            <div className="mt-5">
              <OrderTotals order={order} />
            </div>
          </section>
          {order.receipt && (
            <section className={card}>
              <div className="flex items-center justify-between">
                <h2 className={cardTitle}>И-баримт</h2>
                <ReceiptTextIcon className="size-4 text-caramel" />
              </div>
              <dl className="mt-5 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Дүн</dt>
                  <dd className="tabular-nums">{formatPrice(order.receipt.amountMnt)}</dd>
                </div>
                {order.receipt.lottery && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Сугалааны дугаар</dt>
                    <dd className="font-medium">{order.receipt.lottery}</dd>
                  </div>
                )}
                {order.receipt.ddtd && (
                  <div className="flex flex-col gap-1">
                    <dt className="text-muted-foreground">ДДТД</dt>
                    <dd className="font-mono text-xs break-all">{order.receipt.ddtd}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <section className={card}>
            <h2 className={cardTitle}>Төлөв</h2>
            <div className="mt-5">
              <Timeline order={order} />
            </div>
          </section>
          {order.shippingAddress && (
            <section className={card}>
              <h2 className={cardTitle}>Хүргэх хаяг</h2>
              <p className="mt-4 text-sm font-medium">{order.shippingAddress.name}</p>
              <AddressLines address={order.shippingAddress} />
            </section>
          )}
          <section className="rounded-2xl bg-secondary p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <LifeBuoyIcon className="size-4 text-caramel" />
              <h2 className="font-medium">Тусламж хэрэгтэй юу?</h2>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Захиалга эсвэл буцаалттай холбоотой асуулт байвал{" "}
              <a href={`mailto:${SUPPORT_EMAIL}?subject=${order.number}`} className="font-medium text-foreground underline underline-offset-4">
                {SUPPORT_EMAIL}
              </a>{" "}
              хаягаар эсвэл {SUPPORT_PHONE} утсаар {order.number} дугаараа дурдаж холбогдоорой.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
