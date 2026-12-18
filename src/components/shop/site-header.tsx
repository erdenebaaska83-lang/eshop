import { Suspense } from "react";
import Link from "next/link";
import { HeartIcon, MenuIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn, formatPrice } from "@/lib/utils";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { GIFTS_HREF } from "@/lib/catalog";
import { GIFT_THRESHOLD_MNT } from "@/lib/config";
import { Logo, STORE_NAME } from "./logo";
import { SearchBox } from "./search-box";
import { getUser } from "@/lib/auth/server";
import { getCatalog } from "@/server/catalog";
import { AccountMenu, AccountMenuFallback, CartButton, MobileSearch } from "./header-actions";

export const NAV = [
  { href: "/products", label: "Бүх бараа" },
  { href: "/products?sort=newest", label: "Шинэ" },
  { href: GIFTS_HREF, label: `${formatPrice(GIFT_THRESHOLD_MNT)}-өөс доош бэлэг` },
  { href: "/compare", label: "Харьцуулах" },
];

// Links styled as buttons (Base UI <Button> would add button semantics to an <a>).
const iconLink = buttonVariants({ variant: "ghost", size: "icon" });

export async function SiteHeader() {
  const { categories } = await getCatalog();
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Sheet>
          <SheetTrigger render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Цэс нээх" />}>
            <MenuIcon />
          </SheetTrigger>
          <SheetContent side="left" className="overflow-y-auto p-6">
            <SheetTitle className="font-heading text-2xl">{STORE_NAME}</SheetTitle>
            <nav className="flex flex-col gap-4 font-heading text-xl">
              {NAV.map((item) => (
                <SheetClose key={item.href} nativeButton={false} render={<Link href={item.href} />}>
                  {item.label}
                </SheetClose>
              ))}
            </nav>
            <div className="border-t pt-5">
              <p className="text-[0.7rem] tracking-wider text-muted-foreground uppercase">Ангилал</p>
              <nav className="mt-3 flex flex-col gap-3">
                {categories.map((c) => (
                  <SheetClose key={c.slug} nativeButton={false} render={<Link href={`/categories/${c.slug}`} />}>
                    {c.name}
                  </SheetClose>
                ))}
              </nav>
            </div>
            <nav className="mt-auto flex flex-col gap-3 border-t pt-5 text-muted-foreground">
              <SheetClose nativeButton={false} render={<Link href="/account" />}>
                Миний бүртгэл
              </SheetClose>
              <SheetClose nativeButton={false} render={<Link href="/account/orders" />}>
                Захиалгууд
              </SheetClose>
              <SheetClose nativeButton={false} render={<Link href="/wishlist" />}>
                Хүслийн жагсаалт
              </SheetClose>
            </nav>
          </SheetContent>
        </Sheet>

        <Logo />

        <nav className="hidden gap-7 text-sm md:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground">
              {item.label}
            </Link>
          ))}
        </nav>

        <SearchBox className="ml-auto hidden w-64 lg:block xl:w-72" />

        <div className="ml-auto flex items-center gap-0.5 lg:ml-0">
          <MobileSearch />
          <Link href="/wishlist" aria-label="Хүслийн жагсаалт" className={cn(iconLink, "hidden sm:inline-flex")}>
            <HeartIcon />
          </Link>
          <Suspense fallback={<AccountMenuFallback />}>
            <Account />
          </Suspense>
          <CartButton />
        </div>
      </div>
    </header>
  );
}

async function Account() {
  return <AccountMenu user={await getUser()} />;
}
