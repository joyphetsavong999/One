import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { t } from "@/lib/i18n/lo";
import { DebtorsClient } from "./debtors-client";

export const metadata = { title: `${t.menu.debtors} — ${t.appName}` };

export default async function DebtorsPage() {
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
