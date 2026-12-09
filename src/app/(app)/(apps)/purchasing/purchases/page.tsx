import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { getPurchasesPageData } from "@/modules/purchasing/queries";
import { PurchasesClient } from "@/modules/purchasing/components/purchases-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.purchases} — ${t.appName}` };
}

export default async function PurchasesPage() {
  const t = await getT();
  const session = await auth();
  const canManage =
    canApp(session!.user.access, "purchasing", "MANAGE");

  const { purchases, suppliers, products } = await getPurchasesPageData();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.purchases}</h1>
      <PurchasesClient
        purchases={purchases}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        products={products}
        canManage={canManage}
        canEdit={canApp(session!.user.access, "purchasing", "EDIT")}
      />
    </div>
  );
}
