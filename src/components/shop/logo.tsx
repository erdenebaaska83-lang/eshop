import Link from "next/link";
import { STORE_NAME } from "@/lib/config";
import { cn } from "@/lib/utils";

export { STORE_NAME };

// A shopping bag whose handle is an arch. Stroke-only so it inherits text color.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden className={className}>
      <path d="M6.5 11h19v14.5a2.5 2.5 0 0 1-2.5 2.5H9a2.5 2.5 0 0 1-2.5-2.5z" />
      <path d="M11.5 14.5V9a4.5 4.5 0 0 1 9 0v5.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" aria-label={`${STORE_NAME} нүүр`} className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className="size-8" />
      <span className="font-heading text-2xl leading-none font-medium tracking-tight">{STORE_NAME}</span>
    </Link>
  );
}
