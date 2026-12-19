"use server";

import { and, eq, notInArray } from "drizzle-orm";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth/server";
import { sendEmail, type SendResult } from "@/lib/email";
import { orderNumber } from "@/lib/utils";
import { canTransition, TransitionError, transitionOrder } from "@/server/order-status";
import { resendConfirmation as resend } from "@/server/payments";
import { adjustReceipt, recordRefund, RefundError, sendRefundEmail } from "@/server/refunds";

// Every action re-checks the admin role: server actions are public endpoints.

const mnt = z.number().int().min(0).max(100_000_000);
const ProductInput = z.object({
  id: z.number().int().optional(),
  name: z.string().trim().min(1, "Барааны нэрийг оруулна уу").max(200),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug зөвхөн латин жижиг үсэг, тоо, зураас агуулна")
    .max(200),
  category: z.string().min(1),
  brand: z.string().trim().max(100),
  status: z.enum(s.PRODUCT_STATUSES),
  description: z.string().trim().max(10_000),
  highlights: z.array(z.string().trim().min(1).max(300)).max(20),
  tags: z.array(z.string().trim().min(1).max(50)).max(30),
  specs: z.array(z.tuple([z.string().trim().min(1).max(100), z.string().trim().min(1).max(500)])).max(40),
  images: z.array(z.string().max(2000).regex(/^(\/|https:\/\/)/, "Зургийг эхлээд байршуулна уу")).max(20),
  video: z.string().max(2000).regex(/^(\/|https:\/\/)/, "Видеог эхлээд байршуулна уу").optional(),
  seoTitle: z.string().trim().max(200),
  seoDescription: z.string().trim().max(500),
  variants: z
    .array(
      z.object({
        id: z.number().int().optional(),
        sku: z.string().trim().min(1, "Хувилбар бүрд SKU хэрэгтэй").max(64),
        color: z.string().trim().max(100),
        size: z.string().trim().max(20),
        priceMnt: mnt.min(1, "Хувилбар бүрд үнэ хэрэгтэй"),
        compareAtMnt: mnt.optional(),
        stock: z.number().int().min(0).max(1_000_000),
        lowStockThreshold: z.number().int().min(0).max(10_000),
      }),
    )
    .min(1, "Дор хаяж нэг хувилбар нэмнэ үү")
    .max(100),
});
export type ProductInput = z.infer<typeof ProductInput>;

const NEUTRAL_HEX = "#d6cfc4";
class UserError extends Error {}

/** Create or update a product with its variants and media, in one transaction. */
export async function saveProduct(input: ProductInput): Promise<{ id?: number; error?: string }> {
  await requireAdmin();
  const parsed = ProductInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;

  const [category] = await db.select({ id: s.categories.id }).from(s.categories).where(eq(s.categories.slug, p.category));
  if (!category) return { error: "Ангилал сонгоно уу" };
  const combos = p.variants.map((v) => `${v.color}|${v.size}`);
  if (new Set(combos).size !== combos.length) return { error: "Хоёр хувилбар ижил өнгө, хэмжээтэй байна" };

  try {
    const id = await db.transaction(async (tx) => {
      const existing = p.id ? (await tx.select({ colors: s.products.colors }).from(s.products).where(eq(s.products.id, p.id)))[0] : undefined;
      if (p.id && !existing) throw new UserError("Энэ бараа устсан байна");
      // Keep swatch hex/images for colors that still exist; new color names get a neutral swatch.
      const colors = [...new Set(p.variants.map((v) => v.color).filter(Boolean))].map(
        (name) => existing?.colors.find((c) => c.name === name) ?? { name, hex: NEUTRAL_HEX },
      );
      const values = {
        slug: p.slug,
        name: p.name,
        description: p.description,
        highlights: p.highlights,
        categoryId: category.id,
        brand: p.brand,
        tags: p.tags,
        specs: p.specs,
        colors,
        status: p.status,
        seoTitle: p.seoTitle || null,
        seoDescription: p.seoDescription || null,
        updatedAt: new Date(),
      };
      const id = p.id
        ? (await tx.update(s.products).set(values).where(eq(s.products.id, p.id)).returning({ id: s.products.id }))[0].id
        : (await tx.insert(s.products).values(values).returning({ id: s.products.id }))[0].id;

      // Variants: drop removed rows (cart lines cascade; order history keeps its snapshot), update the rest, insert new ones.
      const keep = p.variants.flatMap((v) => (v.id ? [v.id] : []));
      await tx.delete(s.productVariants).where(and(eq(s.productVariants.productId, id), keep.length ? notInArray(s.productVariants.id, keep) : undefined));
      for (const [position, v] of p.variants.entries()) {
        const row = {
          sku: v.sku.toUpperCase(),
          color: v.color || null,
          size: v.size || null,
          priceMnt: v.priceMnt,
          compareAtMnt: v.compareAtMnt || null,
          stock: v.stock,
          lowStockThreshold: v.lowStockThreshold,
          position,
        };
        if (v.id) await tx.update(s.productVariants).set(row).where(and(eq(s.productVariants.id, v.id), eq(s.productVariants.productId, id)));
        else await tx.insert(s.productVariants).values({ ...row, productId: id });
      }

      // Media: replace with what was submitted (images in order, then the one video).
      await tx.delete(s.productMedia).where(eq(s.productMedia.productId, id));
      const media = [
        ...p.images.map((url, position) => ({ productId: id, url, alt: p.name, position })),
        ...(p.video ? [{ productId: id, url: p.video, alt: p.name, type: "video" as const, position: 0 }] : []),
      ];
      if (media.length) await tx.insert(s.productMedia).values(media);
      return id;
    });
    updateTag("products");
    return { id };
  } catch (err) {
    if (err instanceof UserError) return { error: err.message };
    const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
    const code = e.code ?? e.cause?.code;
    const constraint = e.constraint ?? e.cause?.constraint ?? "";
    if (code === "23505") return { error: constraint.includes("sku") ? "Энэ SKU өөр хувилбарт ашиглагдаж байна" : "Энэ slug аль хэдийн ашиглагдсан" };
    console.error("[saveProduct]", err);
    return { error: "Барааг хадгалж чадсангүй. Дахин оролдоно уу." };
  }
}

export async function setProductStatus(id: number, status: s.ProductStatus) {
  await requireAdmin();
  await db.update(s.products).set({ status: z.enum(s.PRODUCT_STATUSES).parse(status), updatedAt: new Date() }).where(eq(s.products.id, id));
  updateTag("products");
}

/** Sets a variant's on-hand stock (units held by unpaid orders are already subtracted from this number). */
export async function setVariantStock(variantId: number, stock: number) {
  await requireAdmin();
  const n = z.number().int().min(0).max(1_000_000).parse(stock);
  const [v] = await db.update(s.productVariants).set({ stock: n }).where(eq(s.productVariants.id, variantId)).returning({ sku: s.productVariants.sku });
  if (!v) throw new Error("Хувилбар олдсонгүй");
  updateTag("products");
}

/* ---------- Orders ---------- */

/** Why an email wasn't sent, for the admin toast. Never pretends it was sent. */
function emailProblem(res: SendResult | { sent: false; reason: string }) {
  if (res.sent) return null;
  if (res.reason === "blocked_address") return "Туршилтын хаяг (@example.com) руу имэйл илгээхгүй.";
  if (res.reason === "not_configured") return "Имэйл тохируулаагүй (RESEND_API_KEY / EMAIL_FROM).";
  if (res.reason === "not_paid") return "Энэ захиалга төлөгдөөгүй байна.";
  return `Имэйл илгээж чадсангүй${"error" in res && res.error ? `: ${res.error}` : "."}`;
}

const Fulfillment = z.object({
  status: z.enum(s.ORDER_STATUSES).nullable(),
  driver: z.string().trim().max(80),
  driverPhone: z.string().trim().max(30),
  notify: z.boolean(),
});

/**
 * Fulfillment card: an optional status step (only what the state machine allows; never paid/refunded), plus the
 * driver's name and phone. Moving to shipped/delivered can email the customer; the activity log records the email
 * only after Resend accepted it.
 */
export async function updateFulfillment(orderId: number, input: z.infer<typeof Fulfillment>) {
  const admin = await requireAdmin();
  const u = Fulfillment.parse(input);
  const [before] = await db.select({ status: s.orders.status, email: s.orders.email }).from(s.orders).where(eq(s.orders.id, orderId));
  if (!before) return { error: "Захиалга олдсонгүй" };

  await db.update(s.orders).set({ carrier: u.driver || null, trackingNumber: u.driverPhone || null, updatedAt: new Date() }).where(eq(s.orders.id, orderId));
  const to = u.status && u.status !== before.status ? u.status : null;
  if (to) {
    if (!canTransition(before.status, to)) return { error: `“${before.status}” төлвөөс “${to}” руу шилжих боломжгүй` };
    try {
      await transitionOrder(orderId, to, admin.name);
    } catch (err) {
      if (err instanceof TransitionError) return { error: err.message };
      throw err;
    }
  }
  refresh();

  if (!to || !u.notify || (to !== "shipped" && to !== "delivered")) return { emailed: false, emailError: null };
  const text =
    to === "shipped"
      ? [
          `Сайн байна уу,`,
          ``,
          `Таны ${orderNumber(orderId)} захиалга хүргэлтэд гарлаа.`,
          ...(u.driver ? [`Жолооч: ${u.driver}${u.driverPhone ? `, утас ${u.driverPhone}` : ""}`] : []),
          ``,
          `Хүргэлтийн өмнө жолооч тань руу залгана.`,
        ]
      : [`Сайн байна уу,`, ``, `Таны ${orderNumber(orderId)} захиалга хүргэгдлээ. Манайхаар үйлчлүүлсэнд баярлалаа!`];
  const res = await sendEmail({
    to: before.email,
    subject: `${orderNumber(orderId)}: ${to === "shipped" ? "хүргэлтэд гарлаа" : "хүргэгдлээ"}`,
    text: text.join("\n"),
    idempotencyKey: `order-${to}-${orderId}`,
  });
  if (res.sent) await db.insert(s.orderEvents).values({ orderId, status: to, actor: "Систем", note: `Хэрэглэгчид имэйл илгээв (${before.email})` });
  return { emailed: res.sent, emailError: emailProblem(res) };
}

/** Re-sends the order confirmation. Resolves to an error message, or null once sent. */
export async function resendConfirmation(orderId: number) {
  const admin = await requireAdmin();
  const res = await resend(orderId, admin.name);
  refresh();
  return emailProblem(res);
}

const RefundInput = z.object({
  amountMnt: z.number().int().min(1).max(100_000_000),
  bankReference: z.string().trim().min(1, "Банкны гүйлгээний дугаарыг оруулна уу").max(100),
  reason: z.string().trim().min(1, "Шалтгааныг бичнэ үү").max(500),
  restock: z.array(z.object({ itemId: z.number().int(), qty: z.number().int().min(0).max(99) })).max(100),
  notify: z.boolean(),
});

/**
 * Records a bank-transfer refund (no money moves here), then fixes the eBarimt receipt and emails the customer.
 * Returns the problems to show; the refund itself is saved once `error` is absent.
 */
export async function refundOrder(orderId: number, input: z.infer<typeof RefundInput>) {
  const admin = await requireAdmin();
  const parsed = RefundInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const u = parsed.data;
  let result;
  try {
    result = await recordRefund({ orderId, amountMnt: u.amountMnt, bankReference: u.bankReference, reason: u.reason, restock: u.restock, actor: admin.name });
  } catch (err) {
    if (err instanceof RefundError) return { error: err.message };
    console.error("[refund]", err);
    return { error: "Буцаалтыг бүртгэж чадсангүй. Дахин оролдоно уу." };
  }
  if (result.restocked) updateTag("products");
  const receipt = result.lateRefund ? null : await adjustReceipt(orderId);
  const email = u.notify ? emailProblem(await sendRefundEmail(result.refundId)) : null;
  refresh();
  return { receipt: receipt && !receipt.ok ? receipt.message : null, receiptDone: receipt?.ok ? receipt.message : null, emailError: email };
}

/** "И-баримт тохируулах": return / re-issue so the receipt matches what the customer kept. */
export async function fixReceipt(orderId: number) {
  await requireAdmin();
  const res = await adjustReceipt(orderId);
  refresh();
  return res;
}
