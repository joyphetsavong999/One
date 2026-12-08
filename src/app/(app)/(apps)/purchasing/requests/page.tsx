import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { lastSupplierPrices, listPurchaseRequests, listSuppliers } from "@/modules/purchasing/queries";
import { listActiveProductsWithUnits } from "@/modules/master/server";
import { RequestsClient } from "@/modules/purchasing/components/requests-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.pr.title} — ${t.appName}` };
}

export default async function RequestsPage() {
  const [t, session, requests, products, suppliers, last] = await Promise.all([
    getT(),
    auth(),
    listPurchaseRequests(),
    listActiveProductsWithUnits(),
    listSuppliers(),
    lastSupplierPrices(),
  ]);
  const access = session!.user.access;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.pr.title}</h1>
      <RequestsClient
        requests={serialize(requests)}
        products={serialize(products)}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        lastPrice={Object.fromEntries([...last].map(([pid, v]) => [pid, { supplierId: v.supplierId, unitCost: v.unitCost }]))}
        canEdit={canApp(access, "purchasing", "EDIT") || canApp(access, "warehouse", "EDIT")}
        canOrder={canApp(access, "purchasing", "EDIT")}
        canManage={canApp(access, "purchasing", "MANAGE")}
      />
    </div>
  );
}
