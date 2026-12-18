import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/account/auth-form";
import { Eyebrow } from "@/components/shop/section-heading";
import { STORE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Бүртгүүлэх" };

export default function SignUpPage() {
  return (
    <>
      <Eyebrow>{STORE_NAME}-д нэгдэх</Eyebrow>
      <h1 className="mt-3 font-heading text-4xl font-medium tracking-tight">Бүртгэл үүсгэх</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">Хурдан захиалга, захиалгын хяналт, хаанаас ч нээгдэх хүслийн жагсаалт.</p>
      <Suspense>
        <AuthForm mode="sign-up" />
      </Suspense>
    </>
  );
}
