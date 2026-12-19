import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRightIcon } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { ProductEditor } from "@/components/admin/product-editor";
import { DetailSkeleton } from "@/components/admin/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/server";
import { cn, formatDate } from "@/lib/utils";
import { getAllProducts } from "@/server/catalog";

export async function generateMetadata({ params }: PageProps<"/admin/products/[id]">): Promise<Metadata> {
  const id = Number((await params).id);
  return { title: (await getAllProducts()).products.find((p) => p.id === id)?.name ?? "Бараа" };
}

// params are URL data: read them inside Suspense so the admin shell stays instant on navigation.
export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  await requireAdmin();
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <EditProduct params={params} />
    </Suspense>
  );
}

async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { products, categories } = await getAllProducts();
  const product = products.find((p) => p.id === id);
  if (!product) notFound();

  return (
    <>
      <PageHeader
        title={product.name}
        description={`Сүүлд шинэчилсэн ${formatDate(product.updatedAt)}`}
        back={{ href: "/admin/products", label: "Бараа" }}
        actions={
          <Link href={`/products/${product.slug}`} className={cn(buttonVariants({ variant: "outline" }))}>
            Дэлгүүрт харах <ArrowUpRightIcon />
          </Link>
        }
      />
      {/* Remount after each save so new variant ids come back from the server. */}
      <ProductEditor key={product.updatedAt} product={product} categories={categories} />
    </>
  );
}
