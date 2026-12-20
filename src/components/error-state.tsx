"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { SUPPORT_EMAIL } from "@/lib/config";
import { cn } from "@/lib/utils";

/**
 * Shared body of the error.tsx boundaries. In production Server Component errors arrive as a generic message with a
 * `digest` (no details leak); the digest is shown so support can match it to the server log.
 */
export function ErrorState({ error, retry, home = "/" }: { error: unknown; retry: () => void; home?: string }) {
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
      <p className="text-xs tracking-[0.25em] text-muted-foreground uppercase">Алдаа</p>
      <h1 className="mt-3 font-heading text-4xl tracking-tight">Ямар нэг зүйл буруу боллоо</h1>
      <p className="mt-3 text-muted-foreground">Түр хүлээгээд дахин оролдоно уу. Асуудал давтагдвал {SUPPORT_EMAIL} хаягаар бидэнд мэдэгдээрэй.</p>
      {digest && <p className="mt-2 font-mono text-xs text-muted-foreground">Алдааны код: {digest}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button className="h-11 rounded-full px-6" onClick={() => retry()}>
          Дахин оролдох
        </Button>
        <Link href={home} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-full px-6")}>
          Нүүр хуудас
        </Link>
      </div>
    </div>
  );
}
