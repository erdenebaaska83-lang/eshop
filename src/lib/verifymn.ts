import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { paymentEnv } from "@/lib/env";
import * as mock from "@/lib/verifymn-mock";

// Verify.MN client (QPay invoices + eBarimt receipts). Checked against the official docs on 2026-12-18
// (https://verify.mn/openapi.json, info.version 1.42.0; /docs/qpay-invoice, /docs/qpay-status, /docs/callback,
// /docs/ebarimt-receipt, /docs/errors). There is no sandbox: VERIFY_MN_MODE=mock swaps in a local simulator.
// Never log the API key, the callback secret or a full signature.

import { VerifyError, type Invoice, type Receipt } from "@/lib/verifymn-types";

export { VerifyError };
export type { BankLink, Invoice, InvoiceStatus, Receipt } from "@/lib/verifymn-types";

export const isMock = () => paymentEnv().VERIFY_MN_MODE === "mock";

/**
 * POST /qpay/invoices body, serialized in a FIXED field order. A retry must resend these exact bytes with the same
 * Idempotency-Key (a different body under the same key is 422 IDEMPOTENCY_CONFLICT), so it is stored in payments.
 */
export function invoiceBody(amount: number, description: string, callbackUrl: string) {
  return JSON.stringify({ amount, description: description.slice(0, 100), callbackUrl });
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, opts: { body?: string; idempotencyKey?: string; timeoutMs?: number } = {}): Promise<T> {
  const env = paymentEnv();
  let res: Response;
  try {
    res = await fetch(env.VERIFY_MN_BASE_URL + path, {
      method,
      headers: {
        Authorization: `Bearer ${env.VERIFY_MN_API_KEY}`,
        ...(opts.body !== undefined && { "Content-Type": "application/json" }),
        ...(opts.idempotencyKey && { "Idempotency-Key": opts.idempotencyKey }),
      },
      body: opts.body,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
      cache: "no-store",
    });
  } catch (err) {
    // Timeout or network failure: the request may or may not have reached Verify.MN, so it is retryable (same key).
    throw new VerifyError(0, err instanceof Error && err.name === "TimeoutError" ? "TIMEOUT" : "NETWORK", "Verify.MN-д холбогдож чадсангүй");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new VerifyError(res.status, (data && typeof data.code === "string" && data.code) || String(res.status), (data && data.message) || res.statusText);
  }
  return data as T;
}

export function createInvoice(idempotencyKey: string, body: string): Promise<Invoice> {
  if (isMock()) return mock.createInvoice(idempotencyKey, body);
  return call<Invoice>("POST", "/qpay/invoices", { body, idempotencyKey });
}

export function getInvoice(invoiceId: string, timeoutMs?: number): Promise<Invoice> {
  if (isMock()) return mock.getInvoice(invoiceId);
  return call<Invoice>("GET", `/qpay/invoices/${encodeURIComponent(invoiceId)}`, { timeoutMs });
}

export function createReceipt(idempotencyKey: string, body: string): Promise<Receipt> {
  if (isMock()) return mock.createReceipt(idempotencyKey, body);
  return call<Receipt>("POST", "/ebarimt/receipts", { body, idempotencyKey });
}

export function cancelReceipt(ddtd: string): Promise<{ ddtd: string; status: "RETURNED" }> {
  if (isMock()) return mock.cancelReceipt(ddtd);
  return call("DELETE", `/ebarimt/receipts/${encodeURIComponent(ddtd)}`);
}

/* ---------- Callback signatures: x-verify-signature: t=<unix seconds>,s=<64 hex> ---------- */

export const SIGNATURE_TOLERANCE_SEC = 300;

/** hex HMAC-SHA256(secret, "<t>.<path>?<query>"), the path and query exactly as sent (not percent-decoded). */
export function signCallback(pathAndQuery: string, secret: string, t: number) {
  return `t=${t},s=${createHmac("sha256", secret).update(`${t}.${pathAndQuery}`).digest("hex")}`;
}

/**
 * Checks the header against the current secret and, during rotation, the previous one. Timing-safe; rejects
 * timestamps more than 5 minutes away from now.
 */
export function verifyCallbackSignature(pathAndQuery: string, header: string | null, secrets: (string | undefined)[], nowSec = Date.now() / 1000) {
  const m = /^t=(\d{1,12}),s=([0-9a-f]{64})$/.exec(header ?? "");
  if (!m || Math.abs(nowSec - Number(m[1])) > SIGNATURE_TOLERANCE_SEC) return false;
  const given = Buffer.from(m[2], "hex");
  return secrets.some((secret) => {
    if (!secret) return false;
    const expected = createHmac("sha256", secret).update(`${m[1]}.${pathAndQuery}`).digest();
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
}

/** For logs: never the full signature. */
export const redactSignature = (header: string | null) => (header ? header.replace(/s=([0-9a-f]{6})[0-9a-f]+/, "s=$1…") : "none");
