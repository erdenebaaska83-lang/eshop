import { Suspense } from "react";
import { getCartLines, getWishlistSlugs } from "@/server/cart";
import { HydrateStore } from "./store";

/** Streams the session's cart and wishlist into <StoreProvider> without blocking the static shell. */
export function SessionStore() {
  return (
    <Suspense>
      <Session />
    </Suspense>
  );
}

async function Session() {
  const [cart, wishlist] = await Promise.all([getCartLines(), getWishlistSlugs()]);
  return <HydrateStore cart={cart} wishlist={wishlist} />;
}
