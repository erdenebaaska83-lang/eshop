import type { Metadata } from "next";
import { InventoryTable } from "@/components/admin/inventory-table";
import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth/server";
import { getAllProducts } from "@/server/catalog";

export const metadata: Metadata = { title: "Нөөц" };

export default async function InventoryPage() {
  await requireAdmin();
  const rows = (await getAllProducts()).products.flatMap((p) =>
    p.variants.map((v) => ({ ...v, productId: p.id, productSlug: p.slug, productName: p.name, image: p.image })),
  );
  return (
    <>
      <PageHeader
        title="Нөөц"
        description="Хувилбар бүрийн нөөц. Тоог өөрчлөөд гарахад хадгалагдана. Төлбөр хүлээж буй захиалгын барааг аль хэдийн хассан тоо."
      />
      <div className="p-8">
        <InventoryTable rows={rows} />
      </div>
    </>
  );
}
