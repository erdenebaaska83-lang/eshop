import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FixReceiptButton, FulfillmentCard, lateRefundDue, RefundDialog, ResendConfirmationButton } from "@/components/admin/order-actions";
import { PageHeader } from "@/components/admin/page-header";
import { DetailSkeleton } from "@/components/admin/skeletons";
import { OrderStatusBadge, PaymentStatusBadge, ReceiptStatusBadge } from "@/components/admin/status-badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { requireAdmin } from "@/lib/auth/server";
import { activityOf, type AdminOrderDetail } from "@/lib/catalog";
import { SHIPPING, TIME_ZONE } from "@/lib/config";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { getAdminOrder } from "@/server/orders";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[id]">): Promise<Metadata> {
  return { title: `ORD-${(await params).id}` };
}

const time = new Intl.DateTimeFormat("mn-MN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE });
const at = (d?: string) => (d ? time.format(new Date(d)) : "—");

// params are URL data: read them inside Suspense so the admin shell stays instant on navigation.
export default async function OrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  await requireAdmin();
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

/** What the order's eBarimt needs, if anything: the latest receipt vs what the customer kept. */
function receiptFix(o: AdminOrderDetail) {
  const latest = o.receipts.at(-1);
  if (!latest) return null;
  const target = o.totalMnt - o.refundedMnt;
  if (latest.status === "failed") return "Шинээр олгох";
  if (latest.status === "issued" && latest.amountMnt !== target) return target > 0 ? "Буцааж, шинээр олгох" : "И-баримт буцаах";
  if (latest.status === "returned" && target > 0) return "Шинээр олгох";
  return null;
}

async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const order = await getAdminOrder((await params).id);
  if (!order) notFound();
  const a = order.shippingAddress;
  const fix = receiptFix(order);

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {order.number} <OrderStatusBadge status={order.status} />
          </span>
        }
        description={`${formatDate(order.date)} · ${order.payment} · ${SHIPPING[order.shippingMethod].label}`}
        back={{ href: "/admin/orders", label: "Захиалга" }}
        actions={
          <>
            <ResendConfirmationButton order={order} />
            <RefundDialog order={order} />
          </>
        }
      />

      <div className="grid gap-6 p-8 xl:grid-cols-3">
        <div className="grid content-start gap-6 xl:col-span-2">
          {lateRefundDue(order) && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              Энэ захиалга цуцлагдсаны дараа төлбөр орсон бөгөөд нөөц дууссан. Хэрэглэгчид {formatPrice(order.totalMnt - order.refundedMnt)} буцаан шилжүүлээд, “Буцаалт” товчоор бүртгэнэ үү.
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Бараа</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {order.items.map((it) => (
                <div key={it.id} className="flex items-center gap-4">
                  <Image src={it.image} alt="" width={56} height={56} className="size-14 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    {it.slug ? (
                      <Link href={`/products/${it.slug}`} className="font-medium hover:underline">
                        {it.name}
                      </Link>
                    ) : (
                      <p className="font-medium">{it.name}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {[it.options, it.sku].filter(Boolean).join(" · ")}
                      {it.restockedQty > 0 && ` · ${it.restockedQty} нөөцөд буцсан`}
                    </p>
                  </div>
                  <span className="text-muted-foreground tabular-nums">
                    {formatPrice(it.unitPriceMnt)} × {it.qty}
                  </span>
                  <span className="w-28 text-right font-medium tabular-nums">{formatPrice(it.unitPriceMnt * it.qty)}</span>
                </div>
              ))}

              <Separator />

              <dl className="ml-auto grid w-full max-w-xs gap-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Барааны дүн</dt>
                  <dd className="tabular-nums">{formatPrice(order.subtotalMnt)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">{SHIPPING[order.shippingMethod].label}</dt>
                  <dd className="tabular-nums">{order.shippingMnt === 0 ? "Үнэгүй" : formatPrice(order.shippingMnt)}</dd>
                </div>
                <div className="flex justify-between border-t pt-2 font-medium">
                  <dt>Нийт (НӨАТ орсон)</dt>
                  <dd className="tabular-nums">{formatPrice(order.totalMnt)}</dd>
                </div>
                {order.refundedMnt > 0 && (
                  <>
                    <div className="flex justify-between text-destructive">
                      <dt>Буцаасан</dt>
                      <dd className="tabular-nums">−{formatPrice(order.refundedMnt)}</dd>
                    </div>
                    <div className="flex justify-between font-medium">
                      <dt>Цэвэр</dt>
                      <dd className="tabular-nums">{formatPrice(order.totalMnt - order.refundedMnt)}</dd>
                    </div>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Төлбөр ба и-баримт</CardTitle>
              {fix && (
                <CardAction>
                  <FixReceiptButton orderId={order.id} label={fix} />
                </CardAction>
              )}
            </CardHeader>
            <CardContent className="grid gap-5 text-sm">
              <div className="grid gap-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">QPay нэхэмжлэх</p>
                {order.payments.length === 0 && <p className="text-muted-foreground">Нэхэмжлэх алга.</p>}
                {order.payments.map((p) => (
                  <div key={p.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 rounded-lg border p-3">
                    <span className="truncate font-mono text-xs">{p.invoiceId ?? "—"}</span>
                    <PaymentStatusBadge status={p.status} />
                    <span className="text-xs text-muted-foreground">
                      {formatPrice(p.amountMnt)}
                      {p.paidAmountMnt !== undefined && p.paidAmountMnt !== p.amountMnt && ` · төлсөн ${formatPrice(p.paidAmountMnt)}`}
                      {p.paidAt ? ` · төлсөн ${at(p.paidAt)}` : ` · үүсгэсэн ${at(p.createdAt)}`}
                    </span>
                    {p.error && <span className="col-span-2 text-xs text-destructive">{p.error}</span>}
                  </div>
                ))}
              </div>
              <div className="grid gap-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  И-баримт · {order.ebarimt.type === "org" ? `Байгууллага (РД ${order.ebarimt.regNo})` : `Иргэн${order.ebarimt.consumerNo ? ` (${order.ebarimt.consumerNo})` : ""}`}
                </p>
                {order.receipts.length === 0 && <p className="text-muted-foreground">Төлбөр баталгаажсаны дараа автоматаар олгогдоно.</p>}
                {order.receipts.map((r) => (
                  <div key={r.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 rounded-lg border p-3">
                    <span className="truncate font-mono text-xs">
                      #{r.seq} · {r.ddtd ?? "ДДТД хүлээгдэж буй"}
                    </span>
                    <ReceiptStatusBadge status={r.status} />
                    <span className="text-xs text-muted-foreground">
                      {formatPrice(r.amountMnt)}
                      {r.lottery && ` · сугалаа ${r.lottery}`}
                      {r.issuedAt && ` · олгосон ${at(r.issuedAt)}`}
                      {r.returnedAt && ` · буцаасан ${at(r.returnedAt)}`}
                    </span>
                    {r.error && <span className="col-span-2 text-xs text-destructive">{r.error}</span>}
                  </div>
                ))}
              </div>
              {order.refunds.length > 0 && (
                <div className="grid gap-2">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Буцаалт</p>
                  {order.refunds.map((r) => (
                    <div key={r.id} className="grid grid-cols-[1fr_auto] gap-x-4 rounded-lg border p-3">
                      <span>
                        <span className="font-medium tabular-nums">{formatPrice(r.amountMnt)}</span> · <span className="font-mono text-xs">{r.bankReference}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">{at(r.createdAt)}</span>
                      <span className="col-span-2 text-xs text-muted-foreground">
                        {r.reason} · {r.createdBy}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Үйл явдал</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative grid gap-5 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-border">
                {activityOf(order).map((e, i) => (
                  <li key={i} className="relative grid grid-cols-[1fr_auto] gap-x-4 pl-6">
                    <span
                      className={cn("absolute top-1.5 left-0 size-[11px] rounded-full border-2 border-background ring-1 ring-foreground/20", i === 0 ? "bg-caramel" : "bg-muted")}
                    />
                    <p className="font-medium">{e.title}</p>
                    <time className="text-xs text-muted-foreground tabular-nums">{at(e.at)}</time>
                    <p className="col-span-2 text-muted-foreground">
                      {e.text} <span className="text-xs">· {e.actor}</span>
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6 md:grid-cols-2 xl:grid-cols-1">
          <FulfillmentCard key={order.status} order={order} />

          <Card>
            <CardHeader>
              <CardTitle>Хэрэглэгч</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <div>
                <p className="font-medium">{order.customer.name}</p>
                <a href={`mailto:${order.customer.email}`} className="block text-muted-foreground hover:text-foreground hover:underline">
                  {order.customer.email}
                </a>
                {order.customer.phone && (
                  <a href={`tel:${order.customer.phone}`} className="block text-muted-foreground tabular-nums hover:text-foreground hover:underline">
                    {order.customer.phone}
                  </a>
                )}
              </div>
              <div>
                <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Хүргэлтийн хаяг</p>
                {a ? (
                  <address className="not-italic">
                    {a.name}
                    <br />
                    {a.city}, {a.district} дүүрэг, {a.khoroo}
                    <br />
                    {a.line1}
                  </address>
                ) : (
                  <p className="text-muted-foreground">—</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
