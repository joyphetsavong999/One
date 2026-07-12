import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n/lo";
import { SuppliersClient } from "./suppliers-client";

export const metadata = { title: `${t.menu.suppliers} — ${t.appName}` };

export default async function SuppliersPage() {
  const suppliers = await prisma.supplier.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.suppliers}</h1>
      <SuppliersClient suppliers={suppliers} />
    </div>
  );
}
