import type { Metadata } from "next";
import { DownloadIcon } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireAdmin } from "@/lib/auth/server";
import { QPAY_FEE_RATE } from "@/lib/config";

export const metadata: Metadata = { title: "Санхүү" };

// A plain GET form: the browser downloads the CSV from /api/admin/export (admin-checked there too).
export default async function FinancePage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Санхүү" description="Нягтлан бодогчид зориулсан CSV тайлан, огнооны мужаар (Улаанбаатарын цагаар)." />
      <div className="grid max-w-3xl gap-6 p-8">
        <ExportCard
          type="payments"
          title="Төлбөрүүд"
          description={`QPay-ээр баталгаажсан төлбөр бүр: дүн, буцаалт, цэвэр орлого, QPay-ийн ${QPAY_FEE_RATE * 100}% шимтгэл (тооцоолсон), и-баримтын ДДТД.`}
        />
        <ExportCard type="refunds" title="Буцаалтууд" description="Бүртгэсэн буцаалт бүр: дүн, банкны гүйлгээний дугаар, шалтгаан, бүртгэсэн админ." />
      </div>
    </>
  );
}

function ExportCard({ type, title, description }: { type: "payments" | "refunds"; title: string; description: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form method="get" action="/api/admin/export" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="type" value={type} />
          <div className="grid gap-1.5">
            <Label htmlFor={`${type}-from`}>Эхлэх өдөр</Label>
            <Input id={`${type}-from`} name="from" type="date" required className="w-44" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${type}-to`}>Дуусах өдөр</Label>
            <Input id={`${type}-to`} name="to" type="date" required className="w-44" />
          </div>
          <Button type="submit" variant="outline">
            <DownloadIcon /> CSV татах
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
