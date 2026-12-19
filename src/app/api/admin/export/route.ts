import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth/server";
import { ubDayStart } from "@/lib/csv";
import { paymentsCsv, refundsCsv } from "@/server/finance";

// GET /api/admin/export?type=payments|refunds&from=YYYY-MM-DD&to=YYYY-MM-DD (both days inclusive, Ulaanbaatar time).
export async function GET(request: NextRequest) {
  const user = await getUser();
  if (user?.role !== "admin") return new Response("Not found", { status: 404 });

  const q = request.nextUrl.searchParams;
  const type = q.get("type") === "refunds" ? "refunds" : "payments";
  const from = ubDayStart(q.get("from") ?? "");
  const toDay = ubDayStart(q.get("to") ?? "");
  if (!from || !toDay) return new Response("Огноо буруу байна (YYYY-MM-DD).", { status: 400 });
  const to = new Date(toDay.getTime() + 86_400_000);
  if (to <= from) return new Response("Эхлэх огноо дуусах огнооноос өмнө байна.", { status: 400 });
  if (to.getTime() - from.getTime() > 366 * 86_400_000) return new Response("Хамгийн ихдээ 1 жилийн хугацаа сонгоно уу.", { status: 400 });

  const csv = type === "refunds" ? await refundsCsv(from, to) : await paymentsCsv(from, to);
  const name = `maison-${type}-${q.get("from")}-${q.get("to")}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
