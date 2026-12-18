import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/shop/logo";
import { STORE_NAME } from "@/lib/config";

export const metadata: Metadata = {
  title: { default: `${STORE_NAME} удирдлага`, template: `%s · ${STORE_NAME} удирдлага` },
  robots: { index: false, follow: false },
};

// Phase 2 shell. Every admin page calls requireAdmin() itself: a layout renders in parallel with its page,
// so it can't gate page content. The full sidebar nav lands in phase 6.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 flex h-svh w-60 shrink-0 flex-col border-r bg-secondary/40 px-3 py-5">
        <Link href="/admin" className="mb-7 flex items-center gap-2.5 px-3">
          <LogoMark className="size-7" />
          <span className="font-heading text-xl leading-none">
            {STORE_NAME} <span className="text-muted-foreground italic">удирдлага</span>
          </span>
        </Link>
        <Link href="/" className="mt-auto flex h-9 items-center rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
          Дэлгүүр үзэх
        </Link>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
