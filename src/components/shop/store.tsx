"use client";

import Link from "next/link";
import { createContext, use, useEffect, useState } from "react";
import { toast } from "sonner";
import { signInUrl } from "@/lib/auth/next";
import { lineKey, MAX_LINE_QTY, variantOf, type CartLine, type Catalog, type Product } from "@/lib/catalog";
import * as cartActions from "@/server/cart";

// Cart and wishlist are server state (src/server/cart.ts): the UI updates instantly, then adopts what the
// action returns (or rolls back on error). The compare tray stays client-side (localStorage).

export const MAX_COMPARE = 4;
export { lineKey };

type Store = {
  catalog: Catalog & { getProduct: (slug: string) => Product | undefined };
  cart: CartLine[];
  /** false until the session's cart/wishlist arrive; pages show a skeleton instead of a misleading empty state */
  ready: boolean;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  addToCart: (line: CartLine, openDrawer?: boolean) => void;
  setQty: (key: string, qty: number) => void;
  removeLine: (key: string) => void;
  wishlist: string[];
  toggleWishlist: (slug: string) => void;
  compare: string[];
  toggleCompare: (slug: string) => void;
  clearCompare: () => void;
  hydrate: (cart: CartLine[], wishlist: string[]) => void;
};

const StoreContext = createContext<Store | null>(null);

const readCompare = (): string[] => {
  try {
    const saved = JSON.parse(localStorage.getItem("compare") ?? "[]");
    return Array.isArray(saved) ? saved.filter((s): s is string => typeof s === "string").slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
};

export function StoreProvider({ catalog, children }: { catalog: Catalog; children: React.ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [compare, setCompare] = useState<string[]>([]);
  const getProduct = (slug: string) => catalog.products.find((p) => p.slug === slug);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setCompare(readCompare());
  }, []);
  // Persist on change (not in an effect: a write-on-mount would clobber the saved list).
  const saveCompare = (next: string[]) => {
    setCompare(next);
    localStorage.setItem("compare", JSON.stringify(next));
  };

  /** Optimistic cart write: show `next` now, then trust the server's answer (or roll back). */
  function syncCart(next: CartLine[], action: () => Promise<CartLine[]>) {
    const before = cart;
    setCart(next);
    action().then(setCart, () => {
      setCart(before);
      toast.error("Сагсыг шинэчилж чадсангүй", { description: "Дахин оролдоно уу." });
    });
  }
  const lineOf = (key: string) => cart.find((l) => lineKey(l) === key);

  const store: Store = {
    catalog: { ...catalog, getProduct },
    cart,
    ready,
    cartOpen,
    setCartOpen,
    chatOpen,
    setChatOpen,
    addToCart(line, openDrawer = true) {
      const key = lineKey(line);
      const exists = cart.some((l) => lineKey(l) === key);
      const next = exists
        ? cart.map((l) => (lineKey(l) === key ? { ...l, qty: Math.min(l.qty + line.qty, MAX_LINE_QTY) } : l))
        : [...cart, line];
      syncCart(next, () => cartActions.addToCart(line));
      if (openDrawer) setCartOpen(true);
      else toast("Сагсанд нэмэгдлээ", { description: getProduct(line.slug)?.name });
    },
    setQty(key, qty) {
      const line = lineOf(key);
      if (!line || qty < 1 || qty > MAX_LINE_QTY) return;
      syncCart(cart.map((l) => (lineKey(l) === key ? { ...l, qty } : l)), () => cartActions.setCartQty({ ...line, qty }));
    },
    removeLine(key) {
      const line = lineOf(key);
      if (line) syncCart(cart.filter((l) => lineKey(l) !== key), () => cartActions.setCartQty({ ...line, qty: 0 }));
    },
    wishlist,
    toggleWishlist(slug) {
      const saved = wishlist.includes(slug);
      const before = wishlist;
      setWishlist(saved ? wishlist.filter((s) => s !== slug) : [...wishlist, slug]);
      cartActions.toggleWishlist(slug).then(
        (now) => {
          if (now === null) {
            setWishlist(before);
            return void toast("Хадгалахын тулд нэвтэрнэ үү", {
              action: (
                <Link href={signInUrl(location.pathname)} className="ml-auto text-sm font-medium underline underline-offset-4">
                  Нэвтрэх
                </Link>
              ),
            });
          }
          toast(now ? "Хүслийн жагсаалтад хадгаллаа" : "Хүслийн жагсаалтаас хаслаа", { description: getProduct(slug)?.name });
        },
        () => {
          setWishlist(before);
          toast.error("Хүслийн жагсаалтыг шинэчилж чадсангүй");
        },
      );
    },
    compare,
    toggleCompare(slug) {
      if (compare.includes(slug)) return saveCompare(compare.filter((s) => s !== slug));
      if (compare.length >= MAX_COMPARE) return void toast(`Хамгийн ихдээ ${MAX_COMPARE} барааг харьцуулна`);
      saveCompare([...compare, slug]);
    },
    clearCompare: () => saveCompare([]),
    hydrate(nextCart, nextWishlist) {
      setCart(nextCart);
      setWishlist(nextWishlist);
      setReady(true);
    },
  };

  return <StoreContext value={store}>{children}</StoreContext>;
}

/** Rendered by the shop layout inside <Suspense>: hands the session's cart and wishlist to the store. */
export function HydrateStore({ cart, wishlist }: { cart: CartLine[]; wishlist: string[] }) {
  const { hydrate } = useStore();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate is recreated each render; re-run only on new server data
  useEffect(() => hydrate(cart, wishlist), [cart, wishlist]);
  return null;
}

export function useStore() {
  const store = use(StoreContext);
  if (!store) throw new Error("useStore must be used inside <StoreProvider>");
  return store;
}

export const useCatalog = () => useStore().catalog;

/** Cart lines joined with product data + totals (priced per variant). */
export function useCartDetails() {
  const { cart, catalog } = useStore();
  const lines = cart.flatMap((l) => {
    const product = catalog.getProduct(l.slug);
    if (!product) return [];
    const variant = variantOf(product, l);
    const unitPriceMnt = variant?.priceMnt ?? product.priceMnt;
    return [{ ...l, key: lineKey(l), product, variant, unitPriceMnt, lineTotalMnt: unitPriceMnt * l.qty }];
  });
  const subtotalMnt = lines.reduce((sum, l) => sum + l.lineTotalMnt, 0);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  return { lines, subtotalMnt, count };
}
