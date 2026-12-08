import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { DebtorsClient } from "@/modules/wholesale/components/debtors-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.debtors} — ${t.appName}` };
}

export default async function DebtorsPage() {
  const t = await getT();
  const sales = await prisma.sale.findMany({
    where: {
      status: "COMPLETED",
      paymentStatus: { in: ["UNPAID", "PARTIAL"] },
    },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
      payments: { orderBy: { paidAt: "desc" } },
    },
    orderBy: { createdAt: "asc" },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.debtor.title}</h1>
      <DebtorsClient sales={serialize(sales)} />
    </div>
  );
}
