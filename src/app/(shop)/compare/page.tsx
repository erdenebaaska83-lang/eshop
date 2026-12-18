import type { Metadata } from "next";
import { CompareView } from "@/components/shop/compare";

export const metadata: Metadata = { title: "Харьцуулах" };

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="text-xs tracking-[0.25em] text-muted-foreground uppercase">Зэрэгцүүлж харах</p>
      <h1 className="mt-3 mb-10 font-heading text-4xl tracking-tight sm:text-5xl">Бараа харьцуулах</h1>
      <CompareView />
    </div>
  );
}
