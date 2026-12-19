import { Skeleton } from "@/components/ui/skeleton";

/** loading.tsx for the admin list pages (products, orders, inventory). */
export function ListSkeleton() {
  return (
    <>
      <div className="flex h-18 items-center border-b px-8">
        <Skeleton className="h-7 w-40" />
      </div>
      <div className="grid gap-4 p-8">
        <div className="flex gap-3">
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-8 w-36" />
        </div>
        <div className="grid gap-px overflow-hidden rounded-xl ring-1 ring-foreground/10">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14 rounded-none" />
          ))}
        </div>
      </div>
    </>
  );
}

/** Suspense fallback for the [id] detail pages (header + two-column body). */
export function DetailSkeleton() {
  return (
    <>
      <div className="flex h-18 items-center border-b px-8">
        <Skeleton className="h-7 w-64" />
      </div>
      <div className="grid gap-6 p-8 xl:grid-cols-3">
        <div className="grid content-start gap-6 xl:col-span-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
        <div className="grid content-start gap-6">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </div>
    </>
  );
}
