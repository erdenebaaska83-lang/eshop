import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Хянах самбар" };

// Phase 2 stub: proves requireAdmin(). The dashboard lands in phase 6.
export default async function AdminDashboard() {
  const user = await requireAdmin();
  return (
    <div className="p-8">
      <h1 className="font-heading text-3xl font-medium">Хянах самбар</h1>
      <p className="mt-2 text-sm text-muted-foreground">{user.name} · admin</p>
    </div>
  );
}
