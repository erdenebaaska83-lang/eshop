"use client";

import { useState } from "react";
import { AlertTriangleIcon, Loader2Icon, MailIcon, ReceiptIcon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { orderStatusLabel, type AdminOrderDetail, type OrderStatus } from "@/lib/catalog";
import { formatPrice } from "@/lib/utils";
import { fixReceipt, refundOrder, resendConfirmation, updateFulfillment } from "@/server/admin";

const PAID: OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded"];
/** Mirrors ALLOWED in src/server/order-status.ts (the server enforces it; this only hides impossible choices). */
const NEXT: Partial<Record<OrderStatus, OrderStatus[]>> = { pending: ["cancelled"], paid: ["processing"], processing: ["shipped"], shipped: ["delivered"] };
const failed = "Алдаа гарлаа. Дахин оролдоно уу.";

export function ResendConfirmationButton({ order }: { order: AdminOrderDetail }) {
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    const error = await resendConfirmation(order.id).catch(() => failed);
    setSending(false);
    if (error) toast.error("Имэйл илгээгдсэнгүй", { description: error });
    else toast.success("Баталгаажуулах имэйл илгээлээ", { description: order.customer.email });
  }

  return (
    <Button variant="outline" onClick={send} disabled={sending || !PAID.includes(order.status)}>
      {sending ? <Loader2Icon className="animate-spin" /> : <MailIcon />}
      Имэйл дахин илгээх
    </Button>
  );
}

/** Late payment on a cancelled order still waiting for its money back. */
export const lateRefundDue = (o: AdminOrderDetail) => o.status === "cancelled" && o.payments.some((p) => p.status === "paid_needs_refund") && o.refundedMnt < o.totalMnt;

export function RefundDialog({ order }: { order: AdminOrderDetail }) {
  const late = lateRefundDue(order);
  const maxMnt = order.totalMnt - order.refundedMnt;
  const canRefund = maxMnt > 0 && (PAID.includes(order.status) || late);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(maxMnt));
  const [bankReference, setBankReference] = useState("");
  const [reason, setReason] = useState(late ? "Хожуу төлбөр, бараа дууссан" : "");
  const [restock, setRestock] = useState<Record<number, number>>({});
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);
  const value = Number(amount);
  const valid = Number.isInteger(value) && value > 0 && value <= maxMnt && bankReference.trim() !== "" && reason.trim() !== "";

  async function confirm() {
    setSaving(true);
    const res = await refundOrder(order.id, {
      amountMnt: value,
      bankReference,
      reason,
      restock: Object.entries(restock).map(([itemId, qty]) => ({ itemId: Number(itemId), qty })),
      notify,
    }).catch(() => ({ error: failed }) as const);
    setSaving(false);
    if ("error" in res && res.error) return void toast.error("Буцаалт бүртгэгдсэнгүй", { description: res.error });
    if (!("error" in res)) {
      toast.success(`${formatPrice(value)} буцаалт бүртгэлээ`, { description: res.receiptDone ?? undefined });
      if (res.receipt) toast.warning("И-баримт", { description: res.receipt });
      if (res.emailError) toast.warning("Хэрэглэгчид имэйл очсонгүй", { description: res.emailError });
    }
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={late ? "destructive" : "outline"} disabled={!canRefund} />}>
        <RotateCcwIcon /> Буцаалт
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{order.number}: буцаалт бүртгэх</DialogTitle>
          <DialogDescription>Хамгийн ихдээ {formatPrice(maxMnt)} буцаах боломжтой.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-2.5 rounded-lg border border-amber-700/20 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <p>
            Энэ товч <strong>мөнгө шилжүүлэхгүй</strong>. Эхлээд байгууллагын данснаас хэрэглэгч рүү банкаар шилжүүлээд, гүйлгээний дугаарыг энд бүртгэнэ. Хэрэглэгчийн
            дансыг имэйл эсвэл утсаар авна: {order.customer.email}
            {order.customer.phone && `, ${order.customer.phone}`}.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="refund-amount">Дүн (₮)</Label>
              <button type="button" className="text-xs text-muted-foreground hover:text-foreground hover:underline" onClick={() => setAmount(String(maxMnt))}>
                Бүтэн
              </button>
            </div>
            <Input id="refund-amount" type="number" inputMode="numeric" min={1} max={maxMnt} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular-nums" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="refund-ref">Банкны гүйлгээний дугаар</Label>
            <Input id="refund-ref" value={bankReference} onChange={(e) => setBankReference(e.target.value)} className="font-mono text-xs" />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="refund-reason">Шалтгаан</Label>
          <Textarea id="refund-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>

        {!late && (
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Нөөцөд буцаах</legend>
            {order.items.map((it) => {
              const left = it.qty - it.restockedQty;
              return (
                <div key={it.id} className="flex items-center gap-3 rounded-lg border p-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {it.qty} × {it.name}
                    {it.options && <span className="text-muted-foreground"> · {it.options}</span>}
                    {it.restockedQty > 0 && <span className="text-xs text-muted-foreground"> ({it.restockedQty} буцаасан)</span>}
                  </span>
                  <Input
                    type="number"
                    aria-label={`${it.name}: нөөцөд буцаах тоо`}
                    min={0}
                    max={left}
                    disabled={left === 0}
                    value={restock[it.id] ?? 0}
                    onChange={(e) => setRestock((r) => ({ ...r, [it.id]: Math.min(left, Math.max(0, Math.trunc(Number(e.target.value) || 0))) }))}
                    className="h-8 w-16 tabular-nums"
                  />
                </div>
              );
            })}
          </fieldset>
        )}

        <Label className="font-normal text-muted-foreground">
          <Checkbox checked={notify} onCheckedChange={(c) => setNotify(c === true)} />
          Хэрэглэгчид имэйлээр мэдэгдэх
        </Label>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Болих</DialogClose>
          <Button variant="destructive" disabled={!valid || saving} onClick={confirm}>
            {saving && <Loader2Icon className="animate-spin" />}
            {valid ? `${formatPrice(value)} буцаалт бүртгэх` : "Буцаалт бүртгэх"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FulfillmentCard({ order }: { order: AdminOrderDetail }) {
  const options = [order.status, ...(NEXT[order.status] ?? [])];
  const items = options.map((v) => ({ value: v, label: orderStatusLabel[v] }));
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [driver, setDriver] = useState(order.carrier ?? "");
  const [driverPhone, setDriverPhone] = useState(order.trackingNumber ?? "");
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await updateFulfillment(order.id, { status: status === order.status ? null : status, driver, driverPhone, notify }).catch(() => ({ error: failed }));
    setSaving(false);
    if ("error" in res) return void toast.error("Шинэчилж чадсангүй", { description: res.error });
    if (res.emailError && notify) toast.warning("Хадгаллаа, гэхдээ имэйл очсонгүй", { description: res.emailError });
    else toast.success("Хадгаллаа", { description: orderStatusLabel[status] + (res.emailed ? " · хэрэглэгчид имэйл илгээв" : "") });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Хүргэлт</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="order-status">Төлөв</Label>
            <Select items={items} value={status} onValueChange={(v) => v && setStatus(v as OrderStatus)} disabled={options.length === 1}>
              <SelectTrigger id="order-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {order.status === "pending"
                ? "“Төлөгдсөн” төлвийг зөвхөн QPay-ийн баталгаа тавина."
                : options.length === 1
                  ? "Энэ төлвөөс цааш шилжих алхам алга."
                  : "Зөвхөн дараагийн алхам руу шилжинэ."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="driver">Жолооч</Label>
              <Input id="driver" value={driver} onChange={(e) => setDriver(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="driver-phone">Жолоочийн утас</Label>
              <Input id="driver-phone" inputMode="tel" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} className="tabular-nums" />
            </div>
          </div>
          <Label className="font-normal text-muted-foreground">
            <Checkbox checked={notify} onCheckedChange={(c) => setNotify(c === true)} />
            Хүргэлтэд гарах / хүргэгдэх үед хэрэглэгчид имэйл илгээх
          </Label>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2Icon className="animate-spin" />}
            Хадгалах
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Returns / re-issues the eBarimt so it matches what the customer kept, or retries a failed receipt. */
export function FixReceiptButton({ orderId, label }: { orderId: number; label: string }) {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    const res = await fixReceipt(orderId).catch(() => ({ ok: false as const, message: failed }));
    setBusy(false);
    if (res.ok) toast.success("И-баримт", { description: res.message });
    else toast.error("И-баримт", { description: res.message });
  }
  return (
    <Button variant="outline" size="sm" onClick={run} disabled={busy}>
      {busy ? <Loader2Icon className="animate-spin" /> : <ReceiptIcon />}
      {label}
    </Button>
  );
}
