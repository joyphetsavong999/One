import { getT } from "@/core/i18n/server";
import { listPayrollRuns } from "@/modules/hr/queries";
import { PayrollClient } from "@/modules/hr/components/payroll-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.payroll} — ${t.appName}` };
}

// ເມນູນີ້ຕ້ອງມີສິດ MANAGE ໃນ HR (ກວດໃນ proxy ຜ່ານ apps.ts)
export default async function PayrollPage() {
  const t = await getT();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.payroll}</h1>
      <PayrollClient runs={await listPayrollRuns()} />
    </div>
  );
}
