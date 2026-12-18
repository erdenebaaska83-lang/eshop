"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/server";
import { UB_DISTRICTS } from "@/lib/config";
import { findCart } from "@/server/cart-store";
import { cancelOwnOrder, CheckoutError, createOrder, ensureInvoice } from "@/server/checkout";
import { rateLimit } from "@/server/ops";

export type CheckoutState = { error?: string; fields?: Partial<Record<string, string>> } | undefined;

const schema = z
  .object({
    name: z.string().trim().min(2, "Нэрээ бичнэ үү").max(80),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{7}$/, "8 оронтой утасны дугаар оруулна уу"),
    district: z.enum(UB_DISTRICTS, "Дүүргээ сонгоно уу"),
    khoroo: z.coerce.number("Хороогоо оруулна уу").int().min(1, "Хороогоо оруулна уу").max(45, "Хорооны дугаар буруу"),
    line1: z.string().trim().min(5, "Байр, орц, давхар, тоот зэргээ дэлгэрэнгүй бичнэ үү").max(200),
    shippingMethod: z.enum(["standard", "express"]),
    ebarimtType: z.enum(["citizen", "org"]),
    ebarimtRegNo: z.string().trim().optional(),
    ebarimtConsumerNo: z.string().trim().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.ebarimtType === "org" && !/^\d{7}$/.test(v.ebarimtRegNo ?? "")) {
      ctx.addIssue({ code: "custom", path: ["ebarimtRegNo"], message: "Байгууллагын 7 оронтой регистрийн дугаар оруулна уу" });
    }
    if (v.ebarimtType === "citizen" && v.ebarimtConsumerNo && !/^\d{8}$/.test(v.ebarimtConsumerNo)) {
      ctx.addIssue({ code: "custom", path: ["ebarimtConsumerNo"], message: "И-баримтын 8 оронтой хэрэглэгчийн дугаар буруу байна" });
    }
  });

/** Checkout form submit: validate -> reserve stock + pending order -> QPay invoice -> pay page. */
export async function placeOrder(_prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const user = await requireUser("/checkout");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    return { error: "Мэдээллээ шалгана уу.", fields };
  }
  if (!(await rateLimit(`checkout:${user.id}`, 10, 600))) return { error: "Хэт олон оролдлого хийлээ. Хэдэн минутын дараа дахин оролдоно уу." };

  const v = parsed.data;
  const cartId = await findCart(false);
  if (!cartId) return { error: "Таны сагс хоосон байна." };

  let orderId: number;
  try {
    ({ orderId } = await createOrder({ id: user.id, email: user.email }, cartId, {
      address: { name: v.name, phone: v.phone, city: "Улаанбаатар", district: v.district, khoroo: `${v.khoroo}-р хороо`, line1: v.line1 },
      shippingMethod: v.shippingMethod,
      ebarimtType: v.ebarimtType,
      ebarimtRegNo: v.ebarimtRegNo || undefined,
      ebarimtConsumerNo: v.ebarimtConsumerNo || undefined,
    }));
  } catch (err) {
    if (err instanceof CheckoutError) return { error: err.message };
    throw err;
  }
  updateTag("products"); // stock was reserved

  const invoice = await ensureInvoice(orderId);
  if (!invoice.ok) {
    updateTag("products"); // the order was cancelled and its stock put back
    return { error: invoice.message };
  }
  redirect(`/checkout/pay/${orderId}`);
}

export async function cancelMyOrder(orderId: number) {
  const user = await requireUser("/account/orders");
  const ok = await cancelOwnOrder(user.id, z.number().int().positive().parse(orderId));
  if (ok) updateTag("products");
  return ok;
}
