import { Skeleton } from "@/components/ui/skeleton";

/** Generic admin skeleton: header bar + a few blocks. Nested routes reuse it via their own loading.tsx. */
export default function AdminLoading() {
  return (
    <>
      <div className="flex h-18 items-center border-b px-8">
        <Skeleton className="h-7 w-56" />
      </div>
      <div className="grid gap-6 p-8">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </>
  );
}
