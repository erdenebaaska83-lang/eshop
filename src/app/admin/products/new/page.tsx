import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { ProductEditor } from "@/components/admin/product-editor";
import { requireAdmin } from "@/lib/auth/server";
import { getAllProducts } from "@/server/catalog";

export const metadata: Metadata = { title: "Шинэ бараа" };

export default async function NewProductPage() {
  await requireAdmin();
  const { categories } = await getAllProducts();
  return (
    <>
      <PageHeader title="Шинэ бараа" back={{ href: "/admin/products", label: "Бараа" }} />
      <ProductEditor categories={categories} />
    </>
  );
}
