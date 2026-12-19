import type { Metadata } from "next";
import Link from "next/link";
import { MapPinIcon } from "lucide-react";
import { DeleteAccountDialog, ProfileForm } from "@/components/account/account-forms";
import { AddressLines, OrderCard } from "@/components/account/order";
import { SectionHeading } from "@/components/shop/section-heading";
import { requireUser } from "@/lib/auth/server";
import { formatDate } from "@/lib/utils";
import { getMyOrders } from "@/server/orders";

export const metadata: Metadata = { title: "Миний бүртгэл", robots: { index: false } };

const card = "rounded-2xl border bg-card p-5 sm:p-6";
const cardTitle = "font-heading text-xl font-medium";

export default async function AccountPage() {
  const [user, orders] = await Promise.all([requireUser("/account"), getMyOrders()]);
  const address = orders.find((o) => o.shippingAddress?.line1)?.shippingAddress;
  const firstName = user.name.trim().split(/\s+/)[0] || "";
  return (
    <div className="space-y-12">
      <div className="space-y-2">
        <SectionHeading as="h1" eyebrow="Миний бүртгэл" title={firstName ? `Сайн байна уу, ${firstName}.` : "Сайн байна уу."} />
        <p className="text-sm text-muted-foreground">Бүртгүүлсэн: {formatDate(user.createdAt)}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section className={card}>
          <h2 className={cardTitle}>Профайл</h2>
          <div className="mt-5">
            <ProfileForm name={user.name} email={user.email} />
          </div>
        </section>
        <section className={card}>
          <div className="flex items-center justify-between">
            <h2 className={cardTitle}>Хүргэлтийн хаяг</h2>
            <MapPinIcon className="size-4 text-caramel" />
          </div>
          {address ? (
            <>
              <p className="mt-5 text-sm font-medium">{address.name || user.name}</p>
              <AddressLines address={address} />
              <p className="mt-5 border-t pt-4 text-xs leading-5 text-muted-foreground">
                Сүүлийн захиалгаас авсан. Захиалга хийхдээ өөр хаяг оруулж болно.
              </p>
            </>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">Хаяг алга. Захиалга хийхэд оруулсан хаяг энд харагдана.</p>
          )}
        </section>
      </div>

      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-heading text-2xl font-medium">Сүүлийн захиалгууд</h2>
          {orders.length > 0 && (
            <Link href="/account/orders" className="text-sm font-medium underline-offset-4 hover:underline">
              Бүгдийг харах
            </Link>
          )}
        </div>
        <div className="space-y-3">
          {orders.length === 0 && (
            <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
              Захиалга алга.{" "}
              <Link href="/products" className="font-medium text-foreground underline underline-offset-4">
                Бараа үзэх
              </Link>
            </p>
          )}
          {orders.slice(0, 3).map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-destructive/30 p-5 sm:p-6">
        <h2 className="font-heading text-xl font-medium">Бүртгэл устгах</h2>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Профайл, сагс, хүслийн жагсаалт, сэтгэгдлүүд тань бүрмөсөн устна. Төлөгдсөн захиалгын бүртгэлийг нягтлан бодох бүртгэл, татварын
          шаардлагаар хадгалах боловч таны бүртгэлээс салгана.
        </p>
        <div className="mt-5">
          <DeleteAccountDialog />
        </div>
      </section>
    </div>
  );
}
