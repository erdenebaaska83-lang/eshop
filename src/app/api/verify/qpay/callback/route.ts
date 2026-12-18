import { after, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { afterPaid, handleQpayCallback } from "@/server/payments";

// Verify.MN QPay "paid" callback: GET <callbackUrl>&invoiceId=…&status=PAID&amount=…&paidAt=…, signed with
// x-verify-signature. Must answer within 3 s: verify, GET the invoice, markPaid, respond; email + eBarimt run after().
export async function GET(request: NextRequest) {
  // The signature covers the path and query exactly as sent, so take them from the raw URL (no re-encoding).
  const origin = new URL(request.url).origin;
  const pathAndQuery = request.url.startsWith(origin) ? request.url.slice(origin.length) : new URL(request.url).pathname + new URL(request.url).search;
  const { status, result } = await handleQpayCallback(pathAndQuery, request.headers.get("x-verify-signature"));
  if (result) {
    if (result.outcome === "late_paid") revalidateTag("products", { expire: 0 }); // stock was taken again
    after(() => afterPaid(result));
  }
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}
