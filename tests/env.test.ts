import { afterEach, describe, expect, it, vi } from "vitest";

// paymentEnv() caches its first parse, so each case loads a fresh copy of the module.
async function loadPaymentEnv(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const { paymentEnv } = await import("@/lib/env");
  return paymentEnv;
}

const BASE = { NEXT_PUBLIC_APP_URL: "http://localhost:3000", VERIFY_MN_API_KEY: "", VERIFY_MN_CALLBACK_SECRET: "", VERCEL_ENV: "" };

afterEach(() => vi.unstubAllEnvs());

describe("payment env: Verify.MN can be skipped in mock mode", () => {
  it("mock mode without a callback secret uses one random secret shared by the process", async () => {
    const paymentEnv = await loadPaymentEnv({ ...BASE, VERIFY_MN_MODE: "mock" });
    const secret = paymentEnv().VERIFY_MN_CALLBACK_SECRET;
    expect(secret.length).toBeGreaterThanOrEqual(32);
    // A second module instance (another bundle in dev) must sign and verify with the same value.
    expect((await loadPaymentEnv({ ...BASE, VERIFY_MN_MODE: "mock" }))().VERIFY_MN_CALLBACK_SECRET).toBe(secret);
  });

  it("a configured secret is used as is", async () => {
    const paymentEnv = await loadPaymentEnv({ ...BASE, VERIFY_MN_MODE: "mock", VERIFY_MN_CALLBACK_SECRET: "x".repeat(20) });
    expect(paymentEnv().VERIFY_MN_CALLBACK_SECRET).toBe("x".repeat(20));
  });

  it("a configured secret shorter than 16 chars is still rejected", async () => {
    const paymentEnv = await loadPaymentEnv({ ...BASE, VERIFY_MN_MODE: "mock", VERIFY_MN_CALLBACK_SECRET: "short" });
    expect(() => paymentEnv()).toThrow(/16\+ chars/);
  });

  it("live mode still requires the real callback secret", async () => {
    const paymentEnv = await loadPaymentEnv({
      ...BASE,
      VERIFY_MN_MODE: "live",
      NEXT_PUBLIC_APP_URL: "https://shop.example.mn",
      VERIFY_MN_API_KEY: "vrf_test",
    });
    expect(() => paymentEnv()).toThrow(/VERIFY_MN_CALLBACK_SECRET/);
  });

  it("production still refuses mock mode", async () => {
    const paymentEnv = await loadPaymentEnv({ ...BASE, VERIFY_MN_MODE: "mock", VERCEL_ENV: "production" });
    expect(() => paymentEnv()).toThrow(/must be 'live' in production/);
  });
});
