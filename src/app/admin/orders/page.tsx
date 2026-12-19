import type { Metadata } from "next";
import { OrdersTable } from "@/components/admin/orders-table";
import { PageHeader } from "@/components/admin/page-header";
import { getAdminOrders } from "@/server/orders";

export const metadata: Metadata = { title: "Захиалга" };

export default async function OrdersPage() {
  const orders = await getAdminOrders(); // checks admin
  return (
    <>
      <PageHeader title="Захиалга" description="Хүргэлт, төлбөр, буцаалтыг удирдах." />
      <div className="p-8">
        <OrdersTable orders={orders} />
      </div>
    </>
  );
}
