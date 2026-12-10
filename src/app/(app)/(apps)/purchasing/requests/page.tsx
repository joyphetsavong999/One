import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { getRequestsPageData } from "@/modules/purchasing/queries";
import { RequestsClient } from "@/modules/purchasing/components/requests-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.pr.title} — ${t.appName}` };
}

export default async function RequestsPage() {
  const [t, session, { requests, products, suppliers, lastPrice }] = await Promise.all([getT(), auth(), getRequestsPageData()]);
  const access = session!.user.access;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.pr.title}</h1>
      <RequestsClient
        requests={requests}
        products={products}
        suppliers={suppliers}
        lastPrice={lastPrice}
        canEdit={canApp(access, "purchasing", "EDIT") || canApp(access, "warehouse", "EDIT")}
        canOrder={canApp(access, "purchasing", "EDIT")}
        canManage={canApp(access, "purchasing", "MANAGE")}
      />
    </div>
  );
}
