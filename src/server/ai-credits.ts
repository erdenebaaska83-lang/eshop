import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage } from "@/db/schema";
import { AI_FREE_MESSAGES_PER_DAY, TIME_ZONE } from "@/lib/config";

// Free AI messages per Fingerprint visitor per Ulaanbaatar calendar day (the ai_usage table).
export const FREE_CREDITS = AI_FREE_MESSAGES_PER_DAY;

// The DB column default is the server's UTC date; the quota resets at midnight Ulaanbaatar time instead.
const ubToday = sql`(now() at time zone ${TIME_ZONE})::date`;
const usageRow = (visitorId: string, feature: string) => and(eq(aiUsage.visitorId, visitorId), eq(aiUsage.feature, feature), eq(aiUsage.day, ubToday));

export async function creditsLeft(visitorId: string, feature = "chat") {
  const [row] = await db.select({ count: aiUsage.count }).from(aiUsage).where(usageRow(visitorId, feature));
  return Math.max(0, FREE_CREDITS - (row?.count ?? 0));
}

/**
 * Atomically takes one credit in a single upsert, so parallel requests can't overspend: the conflict update only
 * applies while count < FREE_CREDITS, and a skipped update returns no row. Returns credits left, or null if none.
 */
export async function takeCredit(visitorId: string, feature = "chat") {
  const [row] = await db
    .insert(aiUsage)
    .values({ visitorId, feature, day: ubToday, count: 1 })
    .onConflictDoUpdate({
      target: [aiUsage.visitorId, aiUsage.feature, aiUsage.day],
      set: { count: sql`${aiUsage.count} + 1` },
      setWhere: sql`${aiUsage.count} < ${FREE_CREDITS}`,
    })
    .returning({ count: aiUsage.count });
  return row ? FREE_CREDITS - row.count : null;
}

/** Gives a credit back when the AI call itself failed (a bad key or an outage shouldn't burn one). */
export async function refundCredit(visitorId: string, feature = "chat") {
  await db
    .update(aiUsage)
    .set({ count: sql`greatest(${aiUsage.count} - 1, 0)` })
    .where(usageRow(visitorId, feature));
}
