"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BoxesIcon, LandmarkIcon, LayoutDashboardIcon, PackageIcon, ReceiptTextIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Хянах самбар", icon: LayoutDashboardIcon },
  { href: "/admin/products", label: "Бараа", icon: PackageIcon },
  { href: "/admin/orders", label: "Захиалга", icon: ReceiptTextIcon },
  { href: "/admin/inventory", label: "Нөөц", icon: BoxesIcon },
  { href: "/admin/finance", label: "Санхүү", icon: LandmarkIcon },
] as const;

/** Plain list; also used as the Suspense fallback (no active state). */
export function NavItems({ pathname }: { pathname?: string }) {
  return (
    <nav className="grid gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname?.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              active && "bg-accent font-medium text-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminNav() {
  return <NavItems pathname={usePathname()} />;
}
