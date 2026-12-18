import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { QPAY_FEE_RATE, TIME_ZONE } from "@/lib/config";
import { orderStatusLabel, paymentStatusLabel, type OrderStatus, type PaymentStatus } from "@/lib/catalog";
import { toCsv, type Cell } from "@/lib/csv";
import { orderNumber } from "@/lib/utils";

// Finance CSV for the accountant (by date range, Ulaanbaatar days). Payments are counted when QPay confirmed them
// (paid_at), refunds when they were recorded. The QPay fee and net are estimates from the 2% plan, labelled as such.

const ubTime = (d: Date | string | null) =>
  d ? new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE, dateStyle: "short", timeStyle: "short" }).format(new Date(d)) : "";

export async function paymentsCsv(from: Date, to: Date) {
  const rows = await db.execute<{
    order_id: number;
    paid_at: Date;
    order_status: OrderStatus;
    payment_status: PaymentStatus;
    invoice_id: string | null;
    name: string | null;
    email: string;
    phone: string | null;
    subtotal_mnt: number;
    shipping_mnt: number;
    total_mnt: number;
    paid_amount_mnt: number | null;
    refunded_mnt: number;
    ebarimt_type: string;
    ebarimt_reg_no: string | null;
    ebarimt_consumer_no: string | null;
    ddtd: string | null;
  }>(sql`
    select o.id as order_id, p.paid_at, o.status as order_status, p.status as payment_status, p.invoice_id,
      o.shipping_address->>'name' as name, o.email, o.phone, o.subtotal_mnt, o.shipping_mnt, o.total_mnt,
      p.paid_amount_mnt, o.refunded_mnt, o.ebarimt_type, o.ebarimt_reg_no, o.ebarimt_consumer_no,
      (select r.ddtd from ebarimt_receipts r where r.order_id = o.id and r.status = 'issued' order by r.seq desc limit 1) as ddtd
    from payments p join orders o on o.id = p.order_id
    where p.status in ('paid', 'paid_needs_refund') and p.paid_at >= ${from} and p.paid_at < ${to}
    order by p.paid_at`);

  const header: Cell[] = [
    "Захиалга",
    "Төлсөн огноо",
    "Захиалгын төлөв",
    "Төлбөрийн төлөв",
    "QPay нэхэмжлэх",
    "Нэр",
    "Имэйл",
    "Утас",
    "Барааны дүн",
    "Хүргэлт",
    "Захиалгын нийт",
    "Төлсөн дүн",
    "Буцаасан",
    "Цэвэр орлого",
    `QPay шимтгэл ${QPAY_FEE_RATE * 100}% (тооцоолсон)`,
    "Данс руу орох (тооцоолсон)",
    "И-баримт ДДТД",
    "И-баримт төрөл",
    "РД / иргэний дугаар",
  ];
  const body = rows.rows.map((r): Cell[] => {
    const paid = r.paid_amount_mnt ?? r.total_mnt;
    const fee = Math.round(paid * QPAY_FEE_RATE);
    return [
      orderNumber(r.order_id),
      ubTime(r.paid_at),
      orderStatusLabel[r.order_status] ?? r.order_status,
      paymentStatusLabel[r.payment_status] ?? r.payment_status,
      r.invoice_id,
      r.name,
      r.email,
      r.phone,
      r.subtotal_mnt,
      r.shipping_mnt,
      r.total_mnt,
      paid,
      r.refunded_mnt,
      paid - r.refunded_mnt,
      fee,
      paid - fee,
      r.ddtd,
      r.ebarimt_type === "org" ? "Байгууллага" : "Иргэн",
      r.ebarimt_type === "org" ? r.ebarimt_reg_no : r.ebarimt_consumer_no,
    ];
  });
  return toCsv([header, ...body]);
}

export async function refundsCsv(from: Date, to: Date) {
  const rows = await db.execute<{ id: number; order_id: number; created_at: Date; amount_mnt: number; bank_reference: string; reason: string; created_by: string; email: string }>(sql`
    select f.id, f.order_id, f.created_at, f.amount_mnt, f.bank_reference, f.reason, f.created_by, o.email
    from refunds f join orders o on o.id = f.order_id
    where f.created_at >= ${from} and f.created_at < ${to}
    order by f.created_at`);
  return toCsv([
    ["Огноо", "Захиалга", "Имэйл", "Буцаасан дүн", "Банкны гүйлгээ", "Шалтгаан", "Бүртгэсэн"],
    ...rows.rows.map((r): Cell[] => [ubTime(r.created_at), orderNumber(r.order_id), r.email, r.amount_mnt, r.bank_reference, r.reason, r.created_by]),
  ]);
}
