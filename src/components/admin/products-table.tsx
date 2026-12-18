"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { ProductStatusBadge } from "@/components/admin/status-badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LOW_STOCK, type AdminProduct } from "@/lib/catalog";
import { cn, formatDate, formatPrice } from "@/lib/utils";

const STATUSES = [
  { value: "all", label: "Бүх төлөв" },
  { value: "active", label: "Идэвхтэй" },
  { value: "draft", label: "Ноорог" },
  { value: "archived", label: "Архивласан" },
];

// ponytail: plain filtered Table; add sorting/pagination when the catalog grows.
export function ProductsTable({ products }: { products: AdminProduct[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const needle = q.trim().toLowerCase();
  const rows = products.filter(
    (p) =>
      (status === "all" || p.status === status) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.slug.includes(needle) || p.categoryName.toLowerCase().includes(needle)),
  );

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <div className="relative w-80">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Бараа хайх…" className="pl-8" />
        </div>
        <Select items={STATUSES} value={status} onValueChange={(v) => setStatus(v ?? "all")}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="ml-auto text-sm text-muted-foreground">
          {rows.length} / {products.length} бараа
        </p>
      </div>

      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="pl-4">Бараа</TableHead>
              <TableHead>Төлөв</TableHead>
              <TableHead>Ангилал</TableHead>
              <TableHead className="text-right">Хувилбар</TableHead>
              <TableHead className="text-right">Нөөц</TableHead>
              <TableHead className="text-right">Үнэ</TableHead>
              <TableHead className="pr-4">Шинэчилсэн</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="pl-4">
                  <Link href={`/admin/products/${p.id}`} className="group flex items-center gap-3">
                    <Image src={p.image} alt="" width={40} height={40} className="size-10 rounded-md object-cover" />
                    <span className="grid">
                      <span className="font-medium group-hover:underline">{p.name}</span>
                      <span className="text-xs text-muted-foreground">{p.slug}</span>
                    </span>
                  </Link>
                </TableCell>
                <TableCell>
                  <ProductStatusBadge status={p.status} />
                </TableCell>
                <TableCell>{p.categoryName}</TableCell>
                <TableCell className="text-right tabular-nums">{p.variants.length}</TableCell>
                <TableCell className={cn("text-right tabular-nums", p.totalStock <= LOW_STOCK && "font-medium text-amber-700")}>{p.totalStock}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPrice(p.priceMnt)}</TableCell>
                <TableCell className="pr-4 text-muted-foreground">{formatDate(p.updatedAt)}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                  Шүүлтүүрт тохирох бараа алга.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
