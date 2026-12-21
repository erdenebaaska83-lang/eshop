// Netlify Scheduled Function: every 5 minutes (UTC cron) on the published production deploy, ask the app to
// reconcile payments: release expired stock holds and retry payment checks, eBarimt and emails.
// Deploy previews and branch deploys never run it on schedule ("Run now" in the Netlify UI still works).
// Scheduled functions stop after 30 s, so the request is cut at 28 s; the route keeps its own budget below that.
// Needs CRON_SECRET (16+ chars) set in Netlify with the Functions scope; URL is provided by Netlify at runtime.

export const config = { schedule: "*/5 * * * *" };

export default async function reconcileCron(): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const base = process.env.URL;
  if (!secret || !base) {
    console.error("[cron] reconcile skipped: CRON_SECRET or URL is not set");
    return new Response("not configured", { status: 500 });
  }
  try {
    const res = await fetch(new URL("/api/cron/reconcile", base), {
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(28_000),
    });
    const body = await res.text();
    if (!res.ok) console.error(`[cron] reconcile failed: ${res.status} ${body.slice(0, 300)}`);
    else console.log(`[cron] reconcile ok: ${body.slice(0, 300)}`);
    return new Response(null, { status: res.ok ? 200 : 502 });
  } catch (err) {
    console.error("[cron] reconcile request error:", err instanceof Error ? err.message : err);
    return new Response(null, { status: 502 });
  }
}
