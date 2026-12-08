import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { listExpenseAccounts, listExpenses } from "@/modules/accounting/queries";
import { ExpensesClient } from "@/modules/accounting/components/expenses-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.expenses} — ${t.appName}` };
}

// STAFF ຖືກກັນຢູ່ proxy.ts ແລ້ວ
export default async function ExpensesPage() {
  const t = await getT();
  const [expenses, accounts] = await Promise.all([listExpenses(), listExpenseAccounts()]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.expense.title}</h1>
      <ExpensesClient expenses={serialize(expenses)} accounts={accounts} />
    </div>
  );
}
