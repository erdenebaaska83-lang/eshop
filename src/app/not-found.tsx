import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/shop/site-header";
import { SiteFooter } from "@/components/shop/site-footer";
import { SessionStore } from "@/components/shop/session-store";
import { StoreProvider } from "@/components/shop/store";
import { getCatalog } from "@/server/catalog";
import { CartSheet } from "@/components/shop/cart";
import { LogoMark } from "@/components/shop/logo";
import { cn } from "@/lib/utils";

// Renders under the root layout only, so it brings its own shop chrome.
export default async function NotFound() {
  return (
    <StoreProvider catalog={await getCatalog()}>
      <SessionStore />
      <SiteHeader />
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-center px-6 py-28 text-center">
        <LogoMark className="size-12 text-caramel" />
        <p className="mt-8 text-xs tracking-[0.25em] text-muted-foreground uppercase">404</p>
        <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">Энэ өрөө хоосон байна</h1>
        <p className="mt-4 text-muted-foreground">Таны хайсан хуудас зөөгдсөн эсвэл огт байгаагүй. Гоё зүйлс рүү буцъя.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-6")}>
            Нүүр хуудас
          </Link>
          <Link href="/products" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-6")}>
            Бүх бараа
          </Link>
        </div>
      </main>
      <SiteFooter />
      <CartSheet />
    </StoreProvider>
  );
}
