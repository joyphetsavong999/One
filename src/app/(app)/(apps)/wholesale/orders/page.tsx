import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { listSalesOrders } from "@/modules/wholesale/queries";
import { OrdersClient } from "@/modules/wholesale/components/orders-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.order.title} — ${t.appName}` };
}

export default async function OrdersPage() {
  const [t, session, orders] = await Promise.all([getT(), auth(), listSalesOrders()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.order.title}</h1>
      <OrdersClient
        orders={serialize(orders)}
        canManage={canApp(session!.user.access, "wholesale", "MANAGE")}
      />
    </div>
  );
}
