import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { cronSecret } from "@/lib/env";
import { reconcile } from "@/server/payments";

// Vercel Cron (vercel.json, every 5 minutes) sends Authorization: Bearer $CRON_SECRET.
export const maxDuration = 60;

function authorized(header: string | null) {
  const expected = Buffer.from(`Bearer ${cronSecret()}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request.headers.get("authorization"))) return new Response("unauthorized", { status: 401 });
  const summary = await reconcile({ budgetMs: 45_000 });
  if (summary.released || summary.paid) revalidateTag("products", { expire: 0 });
  return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
}
