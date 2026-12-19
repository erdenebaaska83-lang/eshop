import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Phase 8 (plan §5 row 8): the stylist's daily quota is one atomic upsert, so 10 parallel requests get exactly 3
// credits; a failed AI call gives its credit back. Postgres is real; rows are removed afterwards.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

async function load() {
  const { db } = await import("@/db");
  const drizzle = await import("drizzle-orm");
  const credits = await import("@/server/ai-credits");
  return { db, ...drizzle, credits };
}
let m: Awaited<ReturnType<typeof load>>;
const prefix = `aitest-${randomUUID().slice(0, 8)}`;

describe.skipIf(!url)("AI stylist credits (phase 8)", { timeout: 60_000 }, () => {
  beforeAll(async () => {
    m = await load();
  });
  afterAll(async () => {
    if (m) await m.db.execute(m.sql`delete from ai_usage where visitor_id like ${prefix + "%"}`);
  });

  it("10 concurrent requests: exactly 3 get a credit", async () => {
    const visitor = `${prefix}-a`;
    const results = await Promise.all(Array.from({ length: 10 }, () => m.credits.takeCredit(visitor)));
    const granted = results.filter((r) => r !== null);
    expect(granted).toHaveLength(m.credits.FREE_CREDITS);
    expect(granted.sort()).toEqual([0, 1, 2]);
    expect(await m.credits.creditsLeft(visitor)).toBe(0);
  });

  it("a refunded credit can be used once more, never past the limit", async () => {
    const visitor = `${prefix}-b`;
    for (let i = 0; i < 3; i++) expect(await m.credits.takeCredit(visitor)).not.toBeNull();
    expect(await m.credits.takeCredit(visitor)).toBeNull();
    await m.credits.refundCredit(visitor);
    expect(await m.credits.creditsLeft(visitor)).toBe(1);
    const again = await Promise.all(Array.from({ length: 5 }, () => m.credits.takeCredit(visitor)));
    expect(again.filter((r) => r !== null)).toHaveLength(1);
  });

  it("visitors and features are counted separately", async () => {
    expect(await m.credits.creditsLeft(`${prefix}-c`)).toBe(3);
    expect(await m.credits.takeCredit(`${prefix}-c`, "photo")).toBe(2);
    expect(await m.credits.creditsLeft(`${prefix}-c`)).toBe(3);
  });
});
