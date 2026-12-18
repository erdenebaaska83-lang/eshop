"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Loader2Icon, LockIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { FREE_SHIPPING_THRESHOLD_MNT, HOLD_MINUTES, SHIPPING, UB_DISTRICTS, type ShippingMethod } from "@/lib/config";
import { cn, formatPrice } from "@/lib/utils";
import { placeOrder, type CheckoutState } from "@/server/checkout-actions";
import { useCartDetails, useStore } from "./store";

const box = "rounded-2xl border bg-card p-5 sm:p-6";
const choice =
  "flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition-colors has-checked:border-foreground has-checked:bg-secondary/60 has-focus-visible:ring-3 has-focus-visible:ring-ring/30";
const select = "h-9 w-full rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30";

function Field({ id, label, error, children, hint }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

/** Address, phone, delivery and eBarimt details. Totals shown here are a preview: the server re-prices everything. */
export function CheckoutForm({ defaultName }: { defaultName: string }) {
  const { ready } = useStore();
  const { lines, subtotalMnt, count } = useCartDetails();
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrder, undefined);
  const [method, setMethod] = useState<ShippingMethod>("standard");
  const [receipt, setReceipt] = useState<"citizen" | "org">("citizen");
  const f = state?.fields ?? {};
  const err = (k: string) => (f[k] ? { "aria-invalid": true, "aria-describedby": `${k}-error` } : {});

  if (!ready) return <Skeleton className="h-[32rem] rounded-2xl" />;
  if (!lines.length)
    return (
      <div className="rounded-2xl border border-dashed px-6 py-16 text-center">
        <p className="font-heading text-2xl">Таны сагс хоосон байна</p>
        <Link href="/products" className={cn(buttonVariants({ size: "lg" }), "mt-6 h-11 rounded-full px-6")}>
          Дэлгүүр үзэх
        </Link>
      </div>
    );

  const shippingMnt = method === "standard" && subtotalMnt >= FREE_SHIPPING_THRESHOLD_MNT ? 0 : SHIPPING[method].priceMnt;

  return (
    <form
      // onSubmit (not action=) so a failed submit keeps what the shopper typed: React resets forms after an action.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-10 lg:grid-cols-[1fr_24rem] lg:gap-16"
      noValidate
    >
      <div className="space-y-6">
        {state?.error && (
          <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {state.error}
          </p>
        )}

        <section className={box}>
          <h2 className="font-heading text-xl">Хүргэлтийн хаяг</h2>
          <p className="mt-1 text-sm text-muted-foreground">Одоогоор зөвхөн Улаанбаатар хотод хүргэнэ.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Хүлээн авагчийн нэр" error={f.name}>
              <Input id="name" name="name" autoComplete="name" defaultValue={defaultName} required {...err("name")} />
            </Field>
            <Field id="phone" label="Утасны дугаар" error={f.phone} hint="Жолооч хүргэхээсээ өмнө залгана">
              <Input id="phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={8} placeholder="99112233" required {...err("phone")} />
            </Field>
            <Field id="district" label="Дүүрэг" error={f.district}>
              <select id="district" name="district" defaultValue="" required className={select} {...err("district")}>
                <option value="" disabled>
                  Сонгох
                </option>
                {UB_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="khoroo" label="Хороо" error={f.khoroo}>
              <Input id="khoroo" name="khoroo" type="number" inputMode="numeric" min={1} max={45} placeholder="1" required {...err("khoroo")} />
            </Field>
            <div className="sm:col-span-2">
              <Field id="line1" label="Дэлгэрэнгүй хаяг" error={f.line1} hint="Байр, орц, давхар, тоот, орцны код">
                <Input id="line1" name="line1" autoComplete="street-address" required {...err("line1")} />
              </Field>
            </div>
          </div>
        </section>

        <section className={box}>
          <h2 className="font-heading text-xl">Хүргэлтийн төрөл</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(Object.keys(SHIPPING) as ShippingMethod[]).map((m) => {
              const price = m === "standard" && subtotalMnt >= FREE_SHIPPING_THRESHOLD_MNT ? 0 : SHIPPING[m].priceMnt;
              return (
                <label key={m} className={choice}>
                  <input type="radio" name="shippingMethod" value={m} checked={method === m} onChange={() => setMethod(m)} className="mt-0.5 accent-primary" />
                  <span className="flex-1">
                    <span className="block font-medium">{SHIPPING[m].label}</span>
                    <span className="block text-muted-foreground">{SHIPPING[m].detail}</span>
                  </span>
                  <span className="font-medium">{price ? formatPrice(price) : "Үнэгүй"}</span>
                </label>
              );
            })}
          </div>
        </section>

        <section className={box}>
          <h2 className="font-heading text-xl">И-баримт</h2>
          <p className="mt-1 text-sm text-muted-foreground">Төлбөр баталгаажмагц автоматаар олгоно.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                ["citizen", "Хувь хүн"],
                ["org", "Байгууллага"],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className={choice}>
                <input type="radio" name="ebarimtType" value={v} checked={receipt === v} onChange={() => setReceipt(v)} className="mt-0.5 accent-primary" />
                <span className="font-medium">{label}</span>
              </label>
            ))}
          </div>
          <div className="mt-4">
            {receipt === "org" ? (
              <Field id="ebarimtRegNo" label="Байгууллагын регистрийн дугаар" error={f.ebarimtRegNo}>
                <Input id="ebarimtRegNo" name="ebarimtRegNo" inputMode="numeric" maxLength={7} placeholder="1234567" {...err("ebarimtRegNo")} />
              </Field>
            ) : (
              <Field id="ebarimtConsumerNo" label="И-баримтын хэрэглэгчийн дугаар (заавал биш)" error={f.ebarimtConsumerNo} hint="8 оронтой дугаар. Хоосон үлдээвэл сугалааны дугаартай баримт гарна.">
                <Input id="ebarimtConsumerNo" name="ebarimtConsumerNo" inputMode="numeric" maxLength={8} {...err("ebarimtConsumerNo")} />
              </Field>
            )}
          </div>
        </section>
      </div>

      <aside className={cn(box, "h-fit space-y-5 lg:sticky lg:top-28")}>
        <h2 className="font-heading text-2xl">Таны захиалга</h2>
        <ul className="space-y-3">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-3 text-sm">
              <span className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md bg-muted">
                <Image src={l.product.colors?.find((c) => c.name === l.color)?.image ?? l.product.image} alt="" fill sizes="44px" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.product.name}</span>
                <span className="block text-xs text-muted-foreground">{[l.color, l.size, `× ${l.qty}`].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="tabular-nums">{formatPrice(l.lineTotalMnt)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-2.5 border-t pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Барааны дүн ({count})</dt>
            <dd className="tabular-nums">{formatPrice(subtotalMnt)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{SHIPPING[method].label}</dt>
            <dd>{shippingMnt ? formatPrice(shippingMnt) : "Үнэгүй"}</dd>
          </div>
          <div className="flex justify-between border-t pt-3 text-base font-semibold">
            <dt>Нийт төлөх</dt>
            <dd className="tabular-nums">{formatPrice(subtotalMnt + shippingMnt)}</dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">Үнэд НӨАТ орсон. Захиалга үүсэхэд бараа танд {HOLD_MINUTES} минут хадгалагдана.</p>
        <Button type="submit" size="lg" className="h-12 w-full rounded-full" disabled={pending}>
          {pending ? <Loader2Icon className="animate-spin" /> : <LockIcon />} QPay-ээр төлөх
        </Button>
      </aside>
    </form>
  );
}
