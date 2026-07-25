import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { getT } from "@/lib/i18n/server";
import { SalesClient } from "./sales-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.sales} — ${t.appName}` };
}

export default async function SalesPage() {
  const t = await getT();
  const session = await auth();
  const canManage =
    session?.user.role === "OWNER" || session?.user.role === "ADMIN";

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
