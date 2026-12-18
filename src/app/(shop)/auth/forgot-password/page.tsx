import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/account/auth-form";
import { Eyebrow } from "@/components/shop/section-heading";

export const metadata: Metadata = { title: "Нууц үг сэргээх" };

export default function ForgotPasswordPage() {
  return (
    <>
      <Eyebrow>Нууц үгээ мартсан</Eyebrow>
      <h1 className="mt-3 font-heading text-4xl font-medium tracking-tight">Нууц үг сэргээх</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">Шинэ нууц үг тохируулах кодыг имэйлээр илгээнэ.</p>
      <ForgotPasswordForm />
    </>
  );
}
