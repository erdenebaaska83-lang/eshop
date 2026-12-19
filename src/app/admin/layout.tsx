import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRightIcon } from "lucide-react";
import { AdminNav, NavItems } from "@/components/admin/admin-nav";
import { LogoMark } from "@/components/shop/logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { requireAdmin, type SessionUser } from "@/lib/auth/server";
import { STORE_NAME } from "@/lib/config";

export const metadata: Metadata = {
  title: { default: `${STORE_NAME} удирдлага`, template: `%s · ${STORE_NAME} удирдлага` },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 flex h-svh w-60 shrink-0 flex-col border-r bg-secondary/40 px-3 py-5">
        <Link href="/admin" className="mb-7 flex items-center gap-2.5 px-3">
          <LogoMark className="size-7" />
          <span className="translate-y-[0.09em] font-heading text-xl leading-none">
            {STORE_NAME} <span className="text-muted-foreground italic">удирдлага</span>
          </span>
        </Link>

        <Suspense fallback={<NavItems />}>
          <AdminNav />
        </Suspense>

        <div className="mt-auto grid gap-3">
          <Link href="/" className="flex h-9 items-center justify-between rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
            Дэлгүүр үзэх
            <ArrowUpRightIcon className="size-4" />
          </Link>
          <Suspense fallback={<AdminUser />}>
            <SignedInAdmin />
          </Suspense>
        </div>
      </aside>

      {/* Every admin page calls requireAdmin() itself: a layout renders in parallel with its page, so it can't gate page content. */}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

async function SignedInAdmin() {
  return <AdminUser user={await requireAdmin()} />;
}

function AdminUser({ user }: { user?: SessionUser }) {
  return (
    <div className="flex items-center gap-2.5 border-t px-3 pt-4">
      <Avatar size="sm">
        <AvatarFallback className="bg-primary text-[11px] text-primary-foreground">
          {user?.name
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join("")}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-medium">{user?.name ?? "\u00a0"}</p>
        <p className="truncate text-xs text-muted-foreground">{user ? "Админ" : "\u00a0"}</p>
      </div>
    </div>
  );
}
