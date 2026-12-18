import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, desc, eq } from "drizzle-orm";
import { CheckCircle2Icon, ClockIcon, ReceiptTextIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireUser } from "@/lib/auth/server";
import { SHIPPING } from "@/lib/config";
import { cn, formatPrice, orderNumber } from "@/lib/utils";
import { parseOrderId } from "@/server/orders";
import { refreshPayment } from "@/server/payments";

export const metadata: Metadata = { title: "Захиалга", robots: { index: false } };

// Trusts only the database (never the URL): an unpaid order is re-checked with Verify.MN once before rendering.
export default function SuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Result searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Result({ searchParams }: { searchParams: PageProps<"/checkout/success">["searchParams"] }) {
  const raw = String((await searchParams).order ?? "");
  const user = await requireUser(`/checkout/success?order=${encodeURIComponent(raw)}`);
  const id = parseOrderId(raw);
  if (id === null) notFound();
  const load = async () => (await db.select().from(s.orders).where(and(eq(s.orders.id, id), eq(s.orders.userId, user.id))))[0];
  let order = await load();
  if (!order) notFound();
  if (order.status === "pending") {
    // Not paid yet in our DB: ask Verify.MN once (throttled). Post-payment work is left to the callback/cron.
    await refreshPayment(id, "poll").catch(() => null);
    order = (await load())!;
  }
  const [items, [payment], [receipt]] = await Promise.all([
    db.select().from(s.orderItems).where(eq(s.orderItems.orderId, id)),
    db.select().from(s.payments).where(eq(s.payments.orderId, id)).orderBy(desc(s.payments.id)).limit(1),
    db.select().from(s.ebarimtReceipts).where(eq(s.ebarimtReceipts.orderId, id)).orderBy(desc(s.ebarimtReceipts.seq)).limit(1),
  ]);

  if (payment?.status === "paid_needs_refund") {
    return (
      <Panel icon={<ClockIcon className="size-7 text-caramel" />} title="Төлбөр орсон, буцаан олгоно" number={orderNumber(id)}>
        Захиалгын хугацаа дууссаны дараа төлөгдсөн тул бараа дууссан байна. {formatPrice(order.totalMnt)}-ийг бүтнээр нь буцаан шилжүүлнэ. Бид {order.email} хаягаар
        тантай холбогдож дансны мэдээллийг тань авна.
      </Panel>
    );
  }
  if (order.status === "pending" || order.status === "cancelled") {
    return (
      <Panel icon={<ClockIcon className="size-7 text-caramel" />} title="Төлбөр хараахан баталгаажаагүй байна" number={orderNumber(id)}>
        Хэрэв та төлсөн бол хэдэн секундийн дараа дахин шалгана уу.
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={`/checkout/pay/${id}`} className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-6")}>
            Төлбөрийн хуудас руу
          </Link>
        </div>
      </Panel>
    );
  }

  return (
    <div className="space-y-8">
      <Panel icon={<CheckCircle2Icon className="size-7 text-emerald-600" />} title="Баярлалаа! Төлбөр баталгаажлаа" number={orderNumber(id)}>
        Баталгаажуулах мэдээллийг {order.email} хаяг руу илгээнэ. Жолооч хүргэхээсээ өмнө {order.phone ?? "таны утас"} руу залгана.
      </Panel>
      <section className="rounded-2xl border bg-card p-6">
        <ul className="divide-y">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-4 py-3 text-sm">
              <span className="relative h-16 w-13 shrink-0 overflow-hidden rounded-md bg-muted">
                {i.imageUrl && <Image src={i.imageUrl} alt="" fill sizes="52px" className="object-cover" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{i.name}</span>
                <span className="block text-xs text-muted-foreground">{[i.options, `× ${i.qty}`].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="tabular-nums">{formatPrice(i.unitPriceMnt * i.qty)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 border-t pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{SHIPPING[order.shippingMethod].label}</dt>
            <dd>{order.shippingMnt ? formatPrice(order.shippingMnt) : "Үнэгүй"}</dd>
          </div>
          <div className="flex justify-between text-base font-semibold">
            <dt>Нийт (НӨАТ орсон)</dt>
            <dd className="tabular-nums">{formatPrice(order.totalMnt)}</dd>
          </div>
        </dl>
      </section>
      <section className="flex gap-4 rounded-2xl bg-secondary p-6 text-sm">
        <ReceiptTextIcon className="size-5 shrink-0 text-caramel" />
        {receipt?.status === "issued" ? (
          <div className="space-y-1">
            <p className="font-medium">И-баримт олгогдлоо</p>
            <p className="text-muted-foreground">ДДТД: {receipt.ddtd}</p>
            {receipt.lottery && <p className="text-muted-foreground">Сугалааны дугаар: {receipt.lottery}</p>}
          </div>
        ) : (
          <p>И-баримт удахгүй олгогдож, захиалгын дэлгэрэнгүй хэсэгт харагдана.</p>
        )}
      </section>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/account/orders/${id}`} className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-6")}>
          Захиалга харах
        </Link>
        <Link href="/products" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-6")}>
          Дэлгүүр үргэлжлүүлэх
        </Link>
      </div>
    </div>
  );
}

function Panel({ icon, title, number, children }: { icon: React.ReactNode; title: string; number: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="grid size-14 place-items-center rounded-full bg-secondary">{icon}</span>
      <p className="mt-6 text-xs tracking-[0.25em] text-muted-foreground uppercase">{number}</p>
      <h1 className="mt-2 font-heading text-3xl tracking-tight sm:text-4xl">{title}</h1>
      <div className="mt-4 max-w-md text-muted-foreground">{children}</div>
    </div>
  );
}
