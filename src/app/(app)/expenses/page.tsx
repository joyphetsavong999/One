import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { t } from "@/lib/i18n/lo";
import { ExpensesClient } from "./expenses-client";

export const metadata = { title: `${t.menu.expenses} — ${t.appName}` };

// STAFF ຖືກກັນຢູ່ proxy.ts ແລ້ວ
export default async function ExpensesPage() {
  const expenses = await prisma.expense.findMany({
    include: { user: { select: { name: true } } },
    orderBy: { date: "desc" },
    take: 300,
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.expense.title}</h1>
      <ExpensesClient expenses={serialize(expenses)} />
    </div>
  );
}
