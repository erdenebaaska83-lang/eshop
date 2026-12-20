import "server-only";
import type { ReactElement } from "react";
import { Resend } from "resend";
import { emailEnv } from "@/lib/env";

// Transactional email via Resend: a React Email template plus its plain-text twin. The delivery rules live here:
//  - never send to seed/test addresses (@example.com),
//  - without RESEND_API_KEY (local dev) nothing is sent and the result says so — callers never record a fake "sent",
//  - every send carries an idempotency key, so a retry can't deliver the same message twice.

export type SendResult = { sent: true; id: string } | { sent: false; reason: "blocked_address" | "not_configured" | "failed"; error?: string };

const BLOCKED = /@example\.(com|org|net)$/i;

let client: Resend | undefined;

export async function sendEmail(msg: { to: string; subject: string; text: string; react?: ReactElement; idempotencyKey: string }): Promise<SendResult> {
  if (BLOCKED.test(msg.to.trim())) return { sent: false, reason: "blocked_address" };
  const env = emailEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    console.warn(`[email] not configured; skipped "${msg.subject}"`);
    return { sent: false, reason: "not_configured" };
  }
  client ??= new Resend(env.RESEND_API_KEY);
  try {
    const { data, error } = await client.emails.send(
      { from: env.EMAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text, ...(msg.react ? { react: msg.react } : {}) },
      { idempotencyKey: msg.idempotencyKey.slice(0, 256) },
    );
    if (error || !data) return { sent: false, reason: "failed", error: error?.message ?? "unknown" };
    return { sent: true, id: data.id };
  } catch (err) {
    return { sent: false, reason: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}

/** The admin alert recipient, or undefined when not configured (dev). */
export const adminAlertEmail = () => emailEnv().ADMIN_ALERT_EMAIL;