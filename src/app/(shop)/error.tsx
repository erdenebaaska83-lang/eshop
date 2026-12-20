"use client"; // Error boundaries must be Client Components

import { ErrorState } from "@/components/error-state";

export default function ShopError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={error} retry={retry} />;
}
