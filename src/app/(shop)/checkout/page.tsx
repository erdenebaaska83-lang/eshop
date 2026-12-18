import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckoutForm } from "@/components/shop/checkout-form";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Захиалга баталгаажуулах", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      <h1 className="mb-8 font-heading text-4xl tracking-tight sm:text-5xl">Захиалга баталгаажуулах</h1>
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
        <Gate />
      </Suspense>
    </div>
  );
}

async function Gate() {
  const user = await requireUser("/checkout");
  return <CheckoutForm defaultName={user.name ?? ""} />;
}
