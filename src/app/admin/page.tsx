import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AlertTriangleIcon, ArrowDownRightIcon, ArrowUpRightIcon, CircleAlertIcon, PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { OrderStatusBadge, Pill } from "@/components/admin/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/server";
import { cn, formatDate, formatPrice } from "@/lib/utils";
import { getDashboard } from "@/server/orders";

export const metadata: Metadata = { title: "Хянах самбар" };

const viewAll = cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground");

export default async function DashboardPage() {
  const [user, { kpis, revenueSeries, topProducts, lowStock, recentOrders, attention }] = await Promise.all([requireAdmin(), getDashboard()]);
  return (
    <>
      <PageHeader
        title={`Сайн байна уу, ${user.name.split(" ")[0]}`}
        description="Дэлгүүрийн өнөөдрийн байдал."
        actions={
          <Link href="/admin/products/new" className={buttonVariants()}>
            <PlusIcon /> Шинэ бараа
          </Link>
        }
      />

      <div className="grid gap-6 p-8">
        {attention.length > 0 && (
          <Card className="ring-destructive/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CircleAlertIcon className="size-4 text-destructive" /> Төлбөрийн алдаа ба анхаарах зүйлс
              </CardTitle>
              <CardDescription>Буцаалт, дүнгийн зөрүү, и-баримт болон Verify.MN-ийн бүртгэгдсэн алдаанууд.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 lg:grid-cols-3">
              {attention.map((a) => {
                const body = (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium">{a.title}</p>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatDate(a.at)}</span>
                    </div>
                    {a.detail && <p className={cn("mt-1 line-clamp-3 text-xs", a.tone === "bad" ? "text-destructive" : "text-amber-800")}>{a.detail}</p>}
                  </>
                );
                const cls = cn("rounded-lg border p-3", a.tone === "bad" ? "border-destructive/20 bg-destructive/5" : "border-amber-700/20 bg-amber-50");
                return a.href ? (
                  <Link key={a.key} href={a.href} className={cn(cls, "hover:ring-1 hover:ring-foreground/20")}>
                    {body}
                  </Link>
                ) : (
                  <div key={a.key} className={cls}>
                    {body}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {kpis.map((k) => (
            <Card key={k.label}>
              <CardHeader>
                <CardDescription>{k.label}</CardDescription>
                <CardTitle className="font-heading text-3xl font-normal tabular-nums">{k.value}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center gap-2 text-xs text-muted-foreground">
                {k.delta === null ? (
                  <AlertTriangleIcon className="size-3.5 text-caramel" />
                ) : (
                  <span className={cn("inline-flex items-center gap-0.5 font-medium", k.delta >= 0 ? "text-emerald-700" : "text-red-700")}>
                    {k.delta >= 0 ? <ArrowUpRightIcon className="size-3.5" /> : <ArrowDownRightIcon className="size-3.5" />}
                    {Math.abs(k.delta)}%
                  </span>
                )}
                {k.hint}
                {k.delta !== null && " · өмнөхтэй харьцуулахад"}
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <RevenueChart series={revenueSeries} />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Шилдэг бараа</CardTitle>
              <CardDescription>Орлогоор, сүүлийн 30 хоног</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {topProducts.length === 0 && <p className="text-sm text-muted-foreground">Сүүлийн 30 хоногт борлуулалт алга.</p>}
              {topProducts.map((p, i) => (
                <Link key={p.id} href={`/admin/products/${p.id}`} className="group flex items-center gap-3">
                  <span className="w-3 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                  <Image src={p.image} alt="" width={40} height={40} className="size-10 rounded-md object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium group-hover:underline">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.units} ширхэг</p>
                  </div>
                  <span className="font-medium tabular-nums">{formatPrice(p.revenueMnt)}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Сүүлийн захиалгууд</CardTitle>
              <CardAction>
                <Link href="/admin/orders" className={viewAll}>
                  Бүгдийг харах
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Захиалга</TableHead>
                    <TableHead>Хэрэглэгч</TableHead>
                    <TableHead>Төлөв</TableHead>
                    <TableHead>Огноо</TableHead>
                    <TableHead className="pr-4 text-right">Нийт</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="pl-4 font-medium">
                        <Link href={`/admin/orders/${o.id}`} className="hover:underline">
                          {o.number}
                        </Link>
                      </TableCell>
                      <TableCell>{o.customer.name}</TableCell>
                      <TableCell>
                        <OrderStatusBadge status={o.status} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">{formatDate(o.date)}</TableCell>
                      <TableCell className="pr-4 text-right tabular-nums">{formatPrice(o.totalMnt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Нөөц багассан</CardTitle>
              <CardDescription>{lowStock.length} хувилбарыг нөхөх хэрэгтэй</CardDescription>
              <CardAction>
                <Link href="/admin/inventory" className={viewAll}>
                  Нөөц
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-2.5">
              {lowStock.length === 0 && <p className="text-sm text-muted-foreground">Бүх бараа хангалттай нөөцтэй.</p>}
              {lowStock.slice(0, 7).map((v) => (
                <div key={v.sku} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{v.productName}</p>
                    <p className="font-mono text-xs text-muted-foreground">{v.sku}</p>
                  </div>
                  <Pill tone={v.stock === 0 ? "bad" : "warn"}>{v.stock} үлдсэн</Pill>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      </div>
    </>
  );
}
