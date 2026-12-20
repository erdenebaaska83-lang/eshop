"use client"; // Error boundaries must be Client Components

import { ErrorState } from "@/components/error-state";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={error} retry={retry} home="/admin" />;
}
