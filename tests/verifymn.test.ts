import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { invoiceBody, redactSignature, signCallback, verifyCallbackSignature, VerifyError } from "@/lib/verifymn";

// Signature scheme from https://verify.mn/docs/callback: x-verify-signature: t=<unix s>,s=<hex HMAC-SHA256(secret, "<t>.<path>?<query>")>.
const SECRET = "test-secret-0123456789abcdef";
const OLD = "old-secret-0123456789abcdef";
const PATH = "/api/verify/qpay/callback?order=1042&invoiceId=b7e2&status=PAID&amount=180000&paidAt=2026-10-12T06:31:02.000Z";
const NOW = 1_800_000_000;

describe("verifyCallbackSignature", () => {
  it("matches an independently computed HMAC (docs reference algorithm)", () => {
    const s = createHmac("sha256", SECRET).update(`${NOW}.${PATH}`).digest("hex");
    expect(signCallback(PATH, SECRET, NOW)).toBe(`t=${NOW},s=${s}`);
    expect(verifyCallbackSignature(PATH, `t=${NOW},s=${s}`, [SECRET], NOW)).toBe(true);
  });

  it("rejects a wrong secret, a tampered query and a malformed header", () => {
    const header = signCallback(PATH, SECRET, NOW);
    expect(verifyCallbackSignature(PATH, header, ["another-secret-xxxxxxxx"], NOW)).toBe(false);
    expect(verifyCallbackSignature(PATH.replace("order=1042", "order=1043"), header, [SECRET], NOW)).toBe(false);
    expect(verifyCallbackSignature(PATH.replace("amount=180000", "amount=1"), header, [SECRET], NOW)).toBe(false);
    for (const bad of [null, "", "t=1", `s=${"a".repeat(64)}`, header.toUpperCase(), `${header},x=1`]) {
      expect(verifyCallbackSignature(PATH, bad, [SECRET], NOW)).toBe(false);
    }
  });

  it("enforces the ±300 s window", () => {
    expect(verifyCallbackSignature(PATH, signCallback(PATH, SECRET, NOW - 300), [SECRET], NOW)).toBe(true);
    expect(verifyCallbackSignature(PATH, signCallback(PATH, SECRET, NOW - 301), [SECRET], NOW)).toBe(false);
    expect(verifyCallbackSignature(PATH, signCallback(PATH, SECRET, NOW + 301), [SECRET], NOW)).toBe(false);
  });

  it("accepts the previous secret during rotation, ignores an unset one", () => {
    expect(verifyCallbackSignature(PATH, signCallback(PATH, OLD, NOW), [SECRET, OLD], NOW)).toBe(true);
    expect(verifyCallbackSignature(PATH, signCallback(PATH, OLD, NOW), [SECRET, undefined], NOW)).toBe(false);
  });

  it("never logs the full signature", () => {
    const header = signCallback(PATH, SECRET, NOW);
    expect(redactSignature(header)).toMatch(/^t=\d+,s=[0-9a-f]{6}…$/);
  });
});

describe("invoiceBody / VerifyError", () => {
  it("serializes in the fixed field order amount, description, callbackUrl", () => {
    expect(invoiceBody(180000, "ORD-1042 Maison", "https://x.mn/cb?order=1042")).toBe(
      '{"amount":180000,"description":"ORD-1042 Maison","callbackUrl":"https://x.mn/cb?order=1042"}',
    );
    expect(JSON.parse(invoiceBody(1, "x".repeat(150), "https://x")).description).toHaveLength(100);
  });

  it("classifies retryable and admin errors by code/status", () => {
    expect(new VerifyError(0, "TIMEOUT", "").retryable).toBe(true);
    expect(new VerifyError(503, "UNAVAILABLE", "").retryable).toBe(true);
    expect(new VerifyError(424, "RESULT_UNKNOWN", "").retryable).toBe(true);
    expect(new VerifyError(409, "IDEMPOTENCY_IN_PROGRESS", "").retryable).toBe(true);
    expect(new VerifyError(429, "Too Many Requests", "").retryable).toBe(true);
    expect(new VerifyError(422, "IDEMPOTENCY_CONFLICT", "").retryable).toBe(false);
    expect(new VerifyError(402, "INSUFFICIENT_BALANCE", "").retryable).toBe(false);
    expect(new VerifyError(402, "INSUFFICIENT_BALANCE", "").needsAdmin).toBe(true);
    expect(new VerifyError(409, "SETTINGS_INCOMPLETE", "").needsAdmin).toBe(true);
  });
});
