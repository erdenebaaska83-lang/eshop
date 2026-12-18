import { TIME_ZONE } from "@/lib/config";

export { cn } from "cn";

const mnt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 245000 -> "245,000₮" */
export const formatPrice = (amountMnt: number) => `${mnt.format(amountMnt)}₮`;

const dateFmt = new Intl.DateTimeFormat("mn-MN", { year: "numeric", month: "long", day: "numeric", timeZone: TIME_ZONE });

/** ISO timestamp or Date -> Mongolian long date in Ulaanbaatar time. */
export const formatDate = (d: string | Date) => dateFmt.format(new Date(d));

/** Order display number: 1042 -> "ORD-1042" */
export const orderNumber = (id: number) => `ORD-${id}`;
