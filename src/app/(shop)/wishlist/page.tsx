import type { Metadata } from "next";
import { WishlistGrid } from "@/components/account/wishlist-grid";
import { SectionHeading } from "@/components/shop/section-heading";

export const metadata: Metadata = { title: "Хүслийн жагсаалт" };

// proxy.ts sends signed-out visitors to sign in; the data itself is per-session (getWishlistSlugs), never public.
export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 pt-10 sm:px-6 md:pt-14">
      <SectionHeading as="h1" eyebrow="Дараа авахаар хадгалсан" title="Таны хүслийн жагсаалт" />
      <WishlistGrid />
    </div>
  );
}
