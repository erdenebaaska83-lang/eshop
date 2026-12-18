import type { Metadata } from "next";
import { SignOutButton } from "@/components/account/sign-out-button";
import { Eyebrow } from "@/components/shop/section-heading";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Миний бүртгэл" };

// Phase 2 stub: proves the guard. The full account page (profile, recent orders, delete) lands in phase 7.
export default async function AccountPage() {
  const user = await requireUser("/account");
  return (
    <div className="space-y-6">
      <Eyebrow>Миний бүртгэл</Eyebrow>
      <h1 className="font-heading text-4xl font-medium tracking-tight">Сайн байна уу, {user.name}</h1>
      <p className="text-sm text-muted-foreground">{user.email}</p>
      <SignOutButton />
    </div>
  );
}
