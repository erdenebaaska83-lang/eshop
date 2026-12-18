import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { and, desc, eq } from "drizzle-orm";
import { Skeleton } from "@/components/ui/skeleton";
import { PayPanel } from "@/components/shop/pay-panel";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireUser } from "@/lib/auth/server";
import { isMock } from "@/lib/verifymn";
import { orderNumber } from "@/lib/utils";
import { parseOrderId } from "@/server/orders";

export const metadata: Metadata = { title: "QPay төлбөр", robots: { index: false } };

export default function PayPage({ params }: PageProps<"/checkout/pay/[orderId]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="text-xs tracking-[0.25em] text-muted-foreground uppercase">QPay</p>
      <h1 className="mt-3 mb-10 font-heading text-4xl tracking-tight sm:text-5xl">Төлбөр төлөх</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Pay params={params} />
      </Suspense>
    </div>
  );
}

async function Pay({ params }: { params: PageProps<"/checkout/pay/[orderId]">["params"] }) {
  const raw = (await params).orderId;
  const user = await requireUser(`/checkout/pay/${encodeURIComponent(raw)}`);
  const id = parseOrderId(raw);
  if (id === null) notFound();
  const [order] = await db.select().from(s.orders).where(and(eq(s.orders.id, id), eq(s.orders.userId, user.id)));
  if (!order) notFound();
  if (order.status !== "pending" && order.status !== "cancelled") redirect(`/checkout/success?order=${id}`);

  const [payment] = await db.select().from(s.payments).where(eq(s.payments.orderId, id)).orderBy(desc(s.payments.id)).limit(1);
  return (
    <PayPanel
      orderId={id}
      number={orderNumber(id)}
      totalMnt={order.totalMnt}
      orderStatus={order.status}
      holdExpiresAt={order.holdExpiresAt?.toISOString() ?? null}
      payment={payment ? { status: payment.status, qrImage: payment.qrImage, urls: payment.urls } : null}
      mock={isMock()}
    />
  );
}
