import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { adminAlertEmailFor } from "@/emails/admin-alert-email";
import { adminAlertEmail, sendEmail } from "@/lib/email";

/**
 * Urgent admin email (e.g. INSUFFICIENT_BALANCE), at most one per `kind` per hour. Always also recorded as a payment
 * event with `error` set, so it shows on the dashboard's payment-failure list even when the email is throttled.
 */
export async function alertAdmin(kind: string, message: string, ctx: { orderId?: number; invoiceId?: string } = {}) {
  await db.insert(s.paymentEvents).values({ source: "system", type: `alert:${kind}`, orderId: ctx.orderId, invoiceId: ctx.invoiceId, error: message.slice(0, 500) });
  const claimed = await db.execute(sql`
    insert into admin_alerts (kind, last_sent_at, last_message) values (${kind}, now(), ${message.slice(0, 500)})
    on conflict (kind) do update set last_sent_at = now(), last_message = excluded.last_message
      where admin_alerts.last_sent_at < now() - interval '1 hour'
    returning kind`);
  const to = adminAlertEmail();
  if (!claimed.rows.length || !to) return { emailed: false };
  const hour = new Date().toISOString().slice(0, 13);
  const res = await sendEmail({ to, ...adminAlertEmailFor(kind, message), idempotencyKey: `alert-${kind}-${hour}` });
  return { emailed: res.sent };
}

/** Fixed-window counter. True while `key` has made fewer than `limit` calls in the current window. */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const res = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, window_start, count)
    values (${key}, to_timestamp(floor(extract(epoch from now()) / ${windowSec}) * ${windowSec}), 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count`);
  return Number(res.rows[0].count) <= limit;
}
