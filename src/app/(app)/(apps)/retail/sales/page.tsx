import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { SalesClient } from "@/modules/retail/components/sales-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.sales} — ${t.appName}` };
}

export default async function SalesPage() {
  const t = await getT();
  const session = await auth();
  const canManage =
    canApp(session!.user.access, "retail", "MANAGE");

  const sales = await prisma.sale.findMany({
    include: {
      customer: { select: { name: true } },
      user: { select: { name: true } },
      items: { include: { product: { select: { name: true } } } },
      payments: { orderBy: { paidAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.sales}</h1>
      <SalesClient sales={serialize(sales)} canManage={canManage} />
    </div>
  );
}
