"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FlaskConicalIcon, Loader2Icon, RefreshCwIcon, SmartphoneIcon, TimerIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn, formatPrice } from "@/lib/utils";
import { cancelMyOrder } from "@/server/checkout-actions";

type BankLink = { name: string; logo: string; link: string };
export type PayPanelProps = {
  orderId: number;
  number: string;
  totalMnt: number;
  orderStatus: string;
  holdExpiresAt: string | null;
  payment: { status: string; qrImage: string | null; urls: BankLink[] | null } | null;
  mock: boolean;
};

const PAID = ["paid", "processing", "shipped", "delivered", "partially_refunded", "refunded"];
const POLL_MS = 3000;

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  const left = Math.max(0, Date.parse(until) - now);
  return `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}`;
}

/**
 * QR + bank deep links + live status. The browser only ASKS; the server decides (status endpoint -> Verify.MN GET ->
 * markPaid). Polls every 3 s while the tab is visible and the invoice is still open.
 */
export function PayPanel(props: PayPanelProps) {
  const router = useRouter();
  const [orderStatus, setOrderStatus] = useState(props.orderStatus);
  const [paymentStatus, setPaymentStatus] = useState(props.payment?.status ?? null);
  const [hold, setHold] = useState(props.holdExpiresAt);
  const [checking, setChecking] = useState(false);
  const [cancelling, startCancel] = useTransition();
  const [mockPaying, setMockPaying] = useState(false);
  const busy = useRef(false);
  const countdown = useCountdown(orderStatus === "pending" ? hold : null);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    try {
      const res = await fetch(`/api/payments/${props.orderId}/status`, { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as { orderStatus: string; paymentStatus: string | null; holdExpiresAt: string | null };
        setOrderStatus(d.orderStatus);
        setPaymentStatus(d.paymentStatus);
        setHold(d.holdExpiresAt);
        if (PAID.includes(d.orderStatus) || d.paymentStatus === "paid_needs_refund") router.replace(`/checkout/success?order=${props.orderId}`);
      }
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }, [props.orderId, router]);

  const watching = paymentStatus === "open" && !PAID.includes(orderStatus);
  useEffect(() => {
    if (!watching) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      if (document.visibilityState === "visible") timer = setInterval(check, POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check();
      start();
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [watching, check]);

  const cancel = () =>
    startCancel(async () => {
      await cancelMyOrder(props.orderId).catch(() => false);
      toast("Захиалга цуцлагдлаа", { description: "Бараа таны сагсанд хэвээр байна." });
      router.push("/cart");
    });

  const mockPay = async () => {
    setMockPaying(true);
    try {
      const res = await fetch("/api/dev/mock-pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: props.orderId }) });
      if (!res.ok) toast.error("Туршилтын төлбөр амжилтгүй", { description: await res.text() });
      await check();
    } finally {
      setMockPaying(false);
    }
  };

  if (orderStatus === "cancelled" && paymentStatus !== "open") {
    return (
      <div className="rounded-2xl border border-dashed px-6 py-14 text-center">
        <p className="font-heading text-2xl">Захиалга цуцлагдсан</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Төлбөрийн хугацаа дууссан эсвэл захиалга цуцлагдсан. Бараа таны сагсанд хэвээр байгаа тул дахин захиалах боломжтой.</p>
        <Link href="/cart" className={cn(buttonVariants({ size: "lg" }), "mt-6 h-11 rounded-full px-6")}>
          Сагс руу буцах
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 md:grid-cols-[18rem_1fr] md:gap-12">
      <div className="space-y-4">
        <div className="relative mx-auto aspect-square w-full max-w-72 overflow-hidden rounded-2xl border bg-white p-3">
          {props.payment?.qrImage ? (
            <Image src={`data:image/png;base64,${props.payment.qrImage}`} alt={`QPay QR код, ${formatPrice(props.totalMnt)}`} fill unoptimized className="object-contain p-3 [image-rendering:pixelated]" />
          ) : (
            <div className="grid size-full place-items-center text-sm text-muted-foreground">QR код бэлтгэж байна…</div>
          )}
          {props.mock && (
            <span className="absolute inset-x-3 bottom-3 rounded-lg bg-amber-100 px-2 py-1 text-center text-xs font-medium text-amber-900">Туршилтын горим: уншигдахгүй QR</span>
          )}
        </div>
        <p className="text-center text-sm text-muted-foreground">Банкны аппаараа QR кодыг уншуулна уу</p>
      </div>

      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-4 rounded-2xl border bg-card p-5 text-sm">
          <div>
            <dt className="text-muted-foreground">Төлөх дүн</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatPrice(props.totalMnt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Захиалга</dt>
            <dd className="mt-1 text-lg font-medium">{props.number}</dd>
          </div>
          {orderStatus === "pending" && countdown && (
            <div className="col-span-2 flex items-center gap-2 border-t pt-4">
              <TimerIcon className="size-4 text-caramel" />
              <span>
                Бараа танд <strong className="tabular-nums">{countdown}</strong> хадгалагдана
              </span>
            </div>
          )}
          {orderStatus === "cancelled" && (
            <p className="col-span-2 border-t pt-4 text-caramel">Хадгалах хугацаа дууссан. Одоо төлбөл бараа үлдсэн тохиолдолд захиалга баталгаажна, үгүй бол мөнгийг буцаан олгоно.</p>
          )}
        </dl>

        <p className="rounded-xl bg-secondary p-4 text-sm">
          Төлбөрийн хүлээн авагч банкны аппад <strong>«БАТУ МАЙНД»</strong> гэж харагдана. Энэ бол манай төлбөрийн үйлчилгээ үзүүлэгч Verify.MN тул санаа зовох хэрэггүй.
        </p>

        {props.payment?.urls && props.payment.urls.length > 0 && (
          <div>
            <p className="flex items-center gap-2 text-sm font-medium">
              <SmartphoneIcon className="size-4" /> Утаснаас: банкны аппаа сонгоно уу
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {props.payment.urls.map((b) => (
                <li key={b.name}>
                  <a href={b.link} className="flex items-center gap-2 rounded-xl border p-2.5 text-xs hover:bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element -- bank logos come from QPay's CDN */}
                    <img src={b.logo} alt="" className="size-7 rounded-md object-contain" />
                    <span className="truncate">{b.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button size="lg" className="h-11 rounded-full px-5" onClick={check} disabled={checking}>
            {checking ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />} Төлбөр шалгах
          </Button>
          {orderStatus === "pending" && (
            <Button variant="outline" size="lg" className="h-11 rounded-full px-5" onClick={cancel} disabled={cancelling}>
              Цуцлах
            </Button>
          )}
          {props.mock && (
            <Button variant="secondary" size="lg" className="h-11 rounded-full px-5" onClick={mockPay} disabled={mockPaying}>
              {mockPaying ? <Loader2Icon className="animate-spin" /> : <FlaskConicalIcon />} Төлбөр дууриах (туршилт)
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Төлбөр ормогц энэ хуудас автоматаар шинэчлэгдэнэ.</p>
      </div>
    </div>
  );
}
