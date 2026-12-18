import "server-only";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { VerifyError, type Invoice, type Receipt } from "@/lib/verifymn-types";

// VERIFY_MN_MODE=mock: a local stand-in for Verify.MN (which has no sandbox). Stateless apart from the database, so it
// works across serverless instances: an invoice "is paid" once /api/dev/mock-pay recorded a `mock_paid` payment event.
// Production refuses mock mode (src/lib/env.ts).

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
// 1×1 PNG: the pay page labels mock QR codes as test-only, they are not scannable.
const MOCK_QR_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const DAY_MS = 24 * 60 * 60 * 1000;

export async function createInvoice(idempotencyKey: string, body: string): Promise<Invoice> {
  const { amount, description } = JSON.parse(body) as { amount: number; description: string };
  const invoiceId = `mock-${digest(idempotencyKey).slice(0, 24)}`; // same key -> same invoice, like the real API
  const qrText = `MOCK-QPAY-${invoiceId}`;
  return {
    invoiceId,
    status: "OPEN",
    amount,
    description,
    qrText,
    qrImage: MOCK_QR_PNG,
    urls: [{ name: "Туршилтын банк", logo: "/icon.svg", link: `mockbank://q?qPay_QRcode=${qrText}` }],
    expiresAt: new Date(Date.now() + DAY_MS).toISOString(),
  };
}

export async function getInvoice(invoiceId: string): Promise<Invoice> {
  const [payment] = await db.select().from(s.payments).where(eq(s.payments.invoiceId, invoiceId));
  if (!payment) throw new VerifyError(404, "NOT_FOUND", "Нэхэмжлэх олдсонгүй");
  const [paid] = await db
    .select({ at: s.paymentEvents.processedAt })
    .from(s.paymentEvents)
    .where(and(eq(s.paymentEvents.invoiceId, invoiceId), eq(s.paymentEvents.type, "mock_paid")))
    .limit(1);
  const expiresAt = payment.expiresAt ?? new Date(payment.createdAt.getTime() + DAY_MS);
  return {
    invoiceId,
    status: paid ? "PAID" : expiresAt.getTime() < Date.now() ? "EXPIRED" : "OPEN",
    amount: payment.amountMnt,
    description: (JSON.parse(payment.requestBody) as { description: string }).description,
    paidAt: paid ? paid.at.toISOString() : null,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function createReceipt(idempotencyKey: string, body: string): Promise<Receipt> {
  const { amount, customerRegNo } = JSON.parse(body) as { amount: number; customerRegNo?: string };
  const h = digest(idempotencyKey);
  const digits = BigInt(`0x${h}`).toString().padStart(33, "0").slice(0, 33);
  return {
    ddtd: digits,
    status: "ISSUED",
    amount,
    vat: Math.round((amount / 11) * 100) / 100, // 10% VAT included in the price
    lottery: customerRegNo ? null : `MOCK ${digits.slice(-8)}`,
    qrData: `MOCK-EBARIMT-${digits}`,
    date: new Date().toISOString().slice(0, 19).replace("T", " "),
  };
}

export async function cancelReceipt(ddtd: string) {
  return { ddtd, status: "RETURNED" as const };
}
