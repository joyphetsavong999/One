import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { listDebtorSales } from "@/modules/wholesale/queries";
import { DebtorsClient } from "@/modules/wholesale/components/debtors-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.debtors} — ${t.appName}` };
}

export default async function DebtorsPage() {
  const t = await getT();
  const sales = await listDebtorSales();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.debtor.title}</h1>
      <DebtorsClient sales={serialize(sales)} />
    </div>
  );
}
