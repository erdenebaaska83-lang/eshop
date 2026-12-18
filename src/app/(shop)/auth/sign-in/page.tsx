import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/account/auth-form";
import { Eyebrow } from "@/components/shop/section-heading";

export const metadata: Metadata = { title: "Нэвтрэх" };

export default function SignInPage() {
  return (
    <>
      <Eyebrow>Тавтай морил</Eyebrow>
      <h1 className="mt-3 font-heading text-4xl font-medium tracking-tight">Нэвтрэх</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">Захиалгаа хянах, хүслийн жагсаалтаа хадгалах, орхисон газраасаа үргэлжлүүлэх.</p>
      {/* AuthForm reads ?next= (useSearchParams), so it renders inside Suspense. */}
      <Suspense>
        <AuthForm mode="sign-in" />
      </Suspense>
    </>
  );
}
