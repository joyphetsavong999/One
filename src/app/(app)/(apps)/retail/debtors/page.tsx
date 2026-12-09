import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { getExchangeRates } from "@/core/settings";
import { listRetailDebtors } from "@/modules/retail/queries";
import { DebtorsClient } from "@/modules/retail/components/debtors-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.rdebt.title} — ${t.appName}` };
}

export default async function RetailDebtorsPage() {
  const [t, session, data, rates] = await Promise.all([getT(), auth(), listRetailDebtors(), getExchangeRates()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.rdebt.title}</h1>
      <DebtorsClient data={data} rates={rates} canCollect={canApp(session!.user.access, "retail", "EDIT")} />
    </div>
  );
}
