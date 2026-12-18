import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-center gap-3 text-xs tracking-[0.25em] text-muted-foreground uppercase", className)}>
      <span className="h-px w-8 bg-caramel" />
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  href,
  cta,
  as: Heading = "h2",
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  cta?: string;
  as?: "h1" | "h2";
}) {
  return (
    <div className="flex items-end justify-between gap-6">
      <div className="space-y-3">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <Heading className="font-heading text-3xl font-medium tracking-tight md:text-4xl">{title}</Heading>
      </div>
      {href && (
        <Link href={href} className="group flex shrink-0 items-center gap-1.5 text-sm font-medium">
          {cta}
          <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}
