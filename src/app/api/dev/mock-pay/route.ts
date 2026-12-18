import type { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { paymentEnv } from "@/lib/env";
import { isMock, signCallback } from "@/lib/verifymn";

// MOCK MODE ONLY: "pays" the shopper's open invoice, then delivers a signed callback to our own endpoint, exactly as
// Verify.MN would — so the real signature check, GET-invoice and markPaid path is exercised. 404 in live mode, and
// src/lib/env.ts refuses mock mode in production altogether.
export async function POST(request: NextRequest) {
  if (!isMock() || paymentEnv().VERCEL_ENV === "production") return new Response("not found", { status: 404 });
  const user = await getUser();
  if (!user) return new Response("unauthorized", { status: 401 });
  const { orderId } = (await request.json().catch(() => ({}))) as { orderId?: unknown };
  if (typeof orderId !== "number" || !Number.isInteger(orderId)) return new Response("bad request", { status: 400 });

  const [p] = await db
    .select({ invoiceId: s.payments.invoiceId, amount: s.payments.amountMnt })
    .from(s.payments)
    .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
    .where(and(eq(s.payments.orderId, orderId), eq(s.payments.status, "open"), eq(s.orders.userId, user.id)));
  if (!p?.invoiceId) return new Response("no open invoice", { status: 404 });

  const paidAt = new Date().toISOString();
  await db.insert(s.paymentEvents).values({ invoiceId: p.invoiceId, orderId, source: "system", type: "mock_paid" });

  const query = new URLSearchParams({ order: String(orderId), invoiceId: p.invoiceId, status: "PAID", amount: String(p.amount), paidAt });
  const path = `/api/verify/qpay/callback?${query}`;
  const signature = signCallback(path, paymentEnv().VERIFY_MN_CALLBACK_SECRET, Math.floor(Date.now() / 1000));
  const res = await fetch(new URL(path, request.nextUrl.origin), { headers: { "x-verify-signature": signature }, cache: "no-store" });
  return Response.json({ callbackStatus: res.status });
}
