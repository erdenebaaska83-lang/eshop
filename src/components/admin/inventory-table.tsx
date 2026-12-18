"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { toast } from "sonner";
import { StockPill } from "@/components/admin/status-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { InventoryRow } from "@/lib/catalog";
import { setVariantStock } from "@/server/admin";

// ponytail: plain filtered Table; add server pagination once the catalog grows.
export function InventoryTable({ rows: inventoryRows }: { rows: InventoryRow[] }) {
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [stock, setStock] = useState<Record<string, number>>(() => Object.fromEntries(inventoryRows.map((r) => [r.sku, r.stock])));
  const needle = q.trim().toLowerCase();
  const rows = inventoryRows.filter(
    (r) => (!lowOnly || stock[r.sku] <= r.lowStockThreshold) && (!needle || r.productName.toLowerCase().includes(needle) || r.sku.toLowerCase().includes(needle)),
  );
  const lowCount = inventoryRows.filter((r) => stock[r.sku] <= r.lowStockThreshold).length;

  function commit(r: InventoryRow) {
    const next = stock[r.sku];
    if (next === r.stock) return;
    setVariantStock(r.id, next).then(
      () => toast.success(`${r.sku}: нөөц ${next} боллоо`),
      () => {
        setStock((s) => ({ ...s, [r.sku]: r.stock }));
        toast.error(`${r.sku}-ийг шинэчилж чадсангүй`);
      },
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-4">
        <div className="relative w-80">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Бараа эсвэл SKU хайх…" className="pl-8" />
        </div>
        <Label className="font-normal">
          <Switch checked={lowOnly} onCheckedChange={setLowOnly} />
          Зөвхөн цөөхөн үлдсэн
          <span className="rounded-full bg-amber-50 px-1.5 text-xs font-medium text-amber-800 tabular-nums ring-1 ring-amber-700/20">{lowCount}</span>
        </Label>
        <p className="ml-auto text-sm text-muted-foreground">{rows.length} хувилбар</p>
      </div>

      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="pl-4">Бараа</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Сонголт</TableHead>
              <TableHead className="w-28">Нөөц</TableHead>
              <TableHead className="text-right">Босго</TableHead>
              <TableHead className="pr-4">Төлөв</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.sku}>
                <TableCell className="pl-4">
                  <Link href={`/admin/products/${r.productId}`} className="group flex items-center gap-3">
                    <Image src={r.image} alt="" width={36} height={36} className="size-9 rounded-md object-cover" />
                    <span className="font-medium group-hover:underline">{r.productName}</span>
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs">{r.sku}</TableCell>
                <TableCell className="text-muted-foreground">{[r.color, r.size].filter(Boolean).join(" · ") || "—"}</TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={0}
                    aria-label={`${r.sku}-ийн нөөц`}
                    value={stock[r.sku]}
                    onChange={(e) => setStock((s) => ({ ...s, [r.sku]: Math.max(0, Math.trunc(Number(e.target.value) || 0)) }))}
                    onBlur={() => commit(r)}
                    className="h-8 w-20 tabular-nums"
                  />
                </TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">{r.lowStockThreshold}</TableCell>
                <TableCell className="pr-4">
                  <StockPill stock={stock[r.sku]} threshold={r.lowStockThreshold} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                  Цөөхөн үлдсэн бараа алга.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
