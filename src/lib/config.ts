// Business constants in one place (plan A12). Money is whole tögrög (MNT integer).

export const STORE_NAME = "Maison";
export const STORE_TAGLINE = "Goods for living";

// Placeholders until the business confirms them (production checklist). Never a real person's address.
export const SUPPORT_EMAIL = "help@maison.example";
export const SUPPORT_PHONE = "[7700-0000]";

/** Inventory is held for an unpaid order this long; the QPay invoice itself stays payable for 24h. */
export const HOLD_MINUTES = 30;

export const SHIPPING = {
  standard: { label: "Стандарт хүргэлт", detail: "2–3 хоногт", priceMnt: 5_000 },
  express: { label: "Шуурхай хүргэлт", detail: "Тухайн өдөрт", priceMnt: 15_000 },
} as const;
export type ShippingMethod = keyof typeof SHIPPING;

/** Standard shipping is free at or above this subtotal. */
export const FREE_SHIPPING_THRESHOLD_MNT = 200_000;

/** "Gifts under X" menu link and the Gift Edit promo. */
export const GIFT_THRESHOLD_MNT = 150_000;

/** Verify.MN QPay limits (docs: amount 100 – 100,000,000 ₮). */
export const QPAY_MIN_MNT = 100;
export const QPAY_MAX_MNT = 100_000_000;

/** QPay 2% plan: 98% reaches the bank account. Used for the finance CSV only. */
export const QPAY_FEE_RATE = 0.02;

export const TIME_ZONE = "Asia/Ulaanbaatar";

/** Free AI stylist messages per verified browser per Ulaanbaatar day. */
export const AI_FREE_MESSAGES_PER_DAY = 3;

/** Ulaanbaatar districts for the address form (plan A3). */
export const UB_DISTRICTS = [
  "Багануур",
  "Багахангай",
  "Баянгол",
  "Баянзүрх",
  "Налайх",
  "Сонгинохайрхан",
  "Сүхбаатар",
  "Хан-Уул",
  "Чингэлтэй",
] as const;
