"use client";

import Link from "next/link";
import { useState } from "react";
import { HeartIcon, LayoutDashboardIcon, LogOutIcon, PackageIcon, SearchIcon, ShoppingBagIcon, UserIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/client";
import type { SessionUser } from "@/lib/auth/server";
import { SearchBox } from "./search-box";
import { useCartDetails, useStore } from "./store";

export function MobileSearch() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Хайх" />}>
        <SearchIcon />
      </SheetTrigger>
      <SheetContent side="top" className="max-h-[85svh] overflow-y-auto p-4 pt-12">
        <SheetTitle className="sr-only">Хайх</SheetTitle>
        <SearchBox inline autoFocus onDone={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

/** Placeholder while the session streams in (the header itself is static). */
export function AccountMenuFallback() {
  return (
    <Button variant="ghost" size="icon" aria-label="Бүртгэл" disabled>
      <UserIcon />
    </Button>
  );
}

export function AccountMenu({ user }: { user: SessionUser | null }) {
  if (!user) {
    return (
      <Link href="/auth/sign-in" aria-label="Нэвтрэх" className={buttonVariants({ variant: "ghost", size: "icon" })}>
        <UserIcon />
      </Link>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Бүртгэлийн цэс" />}>
        <UserIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-60 p-1.5">
        <div className="flex items-center gap-3 px-1.5 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary font-heading">{(user.name || user.email)[0].toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<Link href="/account" />}>
          <UserIcon /> Миний бүртгэл
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<Link href="/account/orders" />}>
          <PackageIcon /> Захиалгууд
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<Link href="/wishlist" />}>
          <HeartIcon /> Хүслийн жагсаалт
        </DropdownMenuLinkItem>
        {user.role === "admin" && (
          <DropdownMenuLinkItem render={<Link href="/admin" />}>
            <LayoutDashboardIcon /> Удирдлагын самбар
          </DropdownMenuLinkItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOutIcon /> Гарах
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CartButton() {
  const { setCartOpen } = useStore();
  const { count } = useCartDetails();
  return (
    <Button variant="ghost" size="icon" className="relative" aria-label={`Сагс нээх, ${count} бараа`} onClick={() => setCartOpen(true)}>
      <ShoppingBagIcon />
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.6rem] font-semibold text-primary-foreground">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Button>
  );
}
