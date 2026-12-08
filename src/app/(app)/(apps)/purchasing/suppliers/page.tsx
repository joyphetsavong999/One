import { getT } from "@/core/i18n/server";
import { listSuppliers } from "@/modules/purchasing/queries";
import { SuppliersClient } from "@/modules/purchasing/components/suppliers-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.suppliers} — ${t.appName}` };
}

export default async function SuppliersPage() {
  const t = await getT();
  const suppliers = await listSuppliers();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.suppliers}</h1>
      <SuppliersClient suppliers={suppliers} />
    </div>
  );
}
