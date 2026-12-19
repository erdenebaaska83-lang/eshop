import type { Metadata } from "next";
import { VisualSearch } from "@/components/shop/visual-search";

export const metadata: Metadata = { title: "Зургаар хайх" };

export default function VisualSearchPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="flex items-center gap-2 text-xs tracking-[0.25em] text-muted-foreground uppercase">
        Зургаар хайх
        <span className="rounded-full bg-secondary px-2 py-0.5 text-[0.65rem] tracking-normal normal-case">жишээ</span>
      </p>
      <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">Зургаар хайх</h1>
      <p className="mt-3 max-w-xl text-muted-foreground">Таалагдсан зүйлийнхээ зургийг оруулахад ижил төрхтэй барааг санал болгоно.</p>
      <p className="mt-2 mb-10 max-w-xl text-xs text-muted-foreground">
        Энэ бол жишээ дэлгэц: зургийг AI шинжлэхгүй, урьдчилан бэлтгэсэн үр дүнг харуулна.
      </p>
      <VisualSearch />
    </div>
  );
}
