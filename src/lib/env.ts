import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";

// Validated per feature, on first use: a missing/invalid var fails loudly at the feature that needs it, and local
// development can run before every service (ImageKit, Resend, …) is set up. Production requires all of them.
// Secrets live only in .env / Netlify environment variables — never in code, logs or git.

/** `KEY=` in a .env file is "", which should mean "not set". */
const opt = <T extends z.ZodType>(t: T) => z.preprocess((v) => (v === "" ? undefined : v), t.optional());

/**
 * Netlify deploy context: production | deploy-preview | branch-deploy | dev, or "" locally.
 * Netlify exposes CONTEXT only during the build, so next.config.ts bakes it into the bundle as DEPLOY_CONTEXT;
 * the literal `process.env.DEPLOY_CONTEXT` below is what Next replaces. CONTEXT covers scripts run outside Next.
 */
export const deployContext = () => process.env.DEPLOY_CONTEXT || process.env.CONTEXT || "";
export const isProduction = () => deployContext() === "production";

function lazy<T>(parse: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= parse());
}

const paymentSchema = z
  .object({
    NEXT_PUBLIC_APP_URL: z.url(),
    VERIFY_MN_MODE: z.enum(["live", "mock"]).default("mock"),
    VERIFY_MN_BASE_URL: z.url().default("https://api.verify.mn"),
    VERIFY_MN_API_KEY: opt(z.string().startsWith("vrf_")),
    VERIFY_MN_CALLBACK_SECRET: opt(z.string().min(16, "VERIFY_MN_CALLBACK_SECRET must be 16+ chars")),
    VERIFY_MN_CALLBACK_SECRET_PREVIOUS: opt(z.string().min(16)),
    DEPLOY_CONTEXT: opt(z.string()),
  })
  .superRefine((e, ctx) => {
    if (e.VERIFY_MN_MODE === "live" && !e.VERIFY_MN_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["VERIFY_MN_API_KEY"], message: "required when VERIFY_MN_MODE=live" });
    }
    if (e.VERIFY_MN_MODE === "live" && !e.VERIFY_MN_CALLBACK_SECRET) {
      ctx.addIssue({ code: "custom", path: ["VERIFY_MN_CALLBACK_SECRET"], message: "required when VERIFY_MN_MODE=live (16+ chars)" });
    }
    // Mock payments must never be reachable in production.
    if (e.DEPLOY_CONTEXT === "production" && e.VERIFY_MN_MODE !== "live") {
      ctx.addIssue({ code: "custom", path: ["VERIFY_MN_MODE"], message: "must be 'live' in production" });
    }
    if (e.VERIFY_MN_MODE === "live" && !e.NEXT_PUBLIC_APP_URL.startsWith("https://")) {
      ctx.addIssue({ code: "custom", path: ["NEXT_PUBLIC_APP_URL"], message: "QPay callbacks require an https:// URL in live mode" });
    }
  })
  // Mock mode only signs its own simulated callbacks, so Verify.MN can be skipped entirely during development:
  // without a configured secret, a random one lives for this server process. Live mode always requires the real one.
  // Kept on globalThis so every bundle/module instance in the process signs and verifies with the same value.
  .transform((e) => ({ ...e, VERIFY_MN_CALLBACK_SECRET: e.VERIFY_MN_CALLBACK_SECRET ?? mockCallbackSecret() }));

function mockCallbackSecret(): string {
  const g = globalThis as { __verifyMnMockSecret?: string };
  return (g.__verifyMnMockSecret ??= randomBytes(32).toString("base64url"));
}

/** Verify.MN (QPay + eBarimt) settings. */
export const paymentEnv = lazy(() => paymentSchema.parse({ ...process.env, DEPLOY_CONTEXT: deployContext() }));

/** Bearer token the Netlify scheduled function (netlify/functions/reconcile.mts) sends to /api/cron/*. */
export const cronSecret = lazy(() => z.string().min(16, "CRON_SECRET is required (16+ chars)").parse(process.env.CRON_SECRET));

const emailSchema = z
  .object({
    RESEND_API_KEY: opt(z.string().startsWith("re_")),
    EMAIL_FROM: opt(z.string().min(1)),
    ADMIN_ALERT_EMAIL: opt(z.email()),
  })
  .superRefine((e, ctx) => {
    if (!isProduction()) return;
    for (const key of ["RESEND_API_KEY", "EMAIL_FROM", "ADMIN_ALERT_EMAIL"] as const) {
      if (!e[key]) ctx.addIssue({ code: "custom", path: [key], message: "required in production" });
    }
  });

/** Resend + alert recipient. Outside production a missing key means "don't send" (logged, never faked as sent). */
export const emailEnv = lazy(() => emailSchema.parse(process.env));

/** ImageKit upload signing (admin product editor). Undefined when not configured yet: uploads are then refused. */
export const imagekitEnv = lazy(() => {
  const e = z
    .object({ NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY: opt(z.string().min(1)), IMAGEKIT_PRIVATE_KEY: opt(z.string().min(1)) })
    .parse(process.env);
  return e.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY && e.IMAGEKIT_PRIVATE_KEY ? { publicKey: e.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY, privateKey: e.IMAGEKIT_PRIVATE_KEY } : undefined;
});
