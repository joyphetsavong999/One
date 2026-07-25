import { prisma } from "@/lib/prisma";
import { getT } from "@/lib/i18n/server";
import { SuppliersClient } from "./suppliers-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.suppliers} — ${t.appName}` };
}

export default async function SuppliersPage() {
  const t = await getT();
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
