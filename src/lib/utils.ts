import { TIME_ZONE } from "@/lib/config";

export { cn } from "cn";

const mnt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 245000 -> "245,000₮" */
export const formatPrice = (amountMnt: number) => `${mnt.format(amountMnt)}₮`;

const dateFmt = new Intl.DateTimeFormat("mn-MN", { year: "numeric", month: "long", day: "numeric", timeZone: TIME_ZONE });

const timeFmt = new Intl.DateTimeFormat("mn-MN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE });

/** ISO timestamp or Date -> Mongolian long date in Ulaanbaatar time (+ "HH:mm" with `time`). */
export const formatDate = (d: string | Date, opts?: { time?: boolean }) =>
  opts?.time ? `${dateFmt.format(new Date(d))}, ${timeFmt.format(new Date(d))}` : dateFmt.format(new Date(d));

/** Order display number: 1042 -> "ORD-1042" */
export const orderNumber = (id: number) => `ORD-${id}`;
