import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { getLowStock } from "@/modules/warehouse/queries";
import { AlertsClient } from "@/modules/warehouse/components/alerts-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.stockExtra.lowTitle} — ${t.appName}` };
}

export default async function AlertsPage() {
  const [t, session, rows] = await Promise.all([getT(), auth(), getLowStock()]);
  const access = session!.user.access;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.stockExtra.lowTitle}</h1>
      <AlertsClient rows={rows} canRequest={canApp(access, "warehouse", "EDIT") || canApp(access, "purchasing", "EDIT")} />
    </div>
  );
}
