import "server-only";
import { apiGet } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type {
  AccountRows,
  ExpenseAccounts,
  ExpenseRows,
  JournalRows,
  Ledger,
  Opening,
  Payables,
  Periods,
  Statements,
  SupplierPayments,
} from "@one/domain/accounting/queries";

export type { Statements };

// ອ່ານຂໍ້ມູນແອັບບັນຊີຈາກ api (NestJS) — ຜົນເປັນ JSON: Date / Decimal ກາຍເປັນ string (Serialized)

const qs = (p: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1])).toString();
  return s ? `?${s}` : "";
};

export const journalPage = () =>
  apiGet<Serialized<{ entries: JournalRows; accounts: AccountRows; opening: Opening }>>("/accounting/journal");
export const listAccounts = () => apiGet<Serialized<AccountRows>>("/accounting/accounts");
/** ບັນຊີແຍກປະເພດ ເງິນສົດ (1101) / ທະນາຄານ (1102) — from/to ແບບ yyyy-MM-dd */
export const accountLedger = (acc: string, from: string, to: string) =>
  apiGet<Serialized<Ledger>>(`/accounting/ledger${qs({ acc, from, to })}`);
/** ງົບທົດລອງ + ງົບດຸ່ນດ່ຽງ (ສະສົມຮອດ to) ແລະກຳໄລ-ຂາດທຶນ (from..to) */
export const getStatements = (from: string, to: string) => apiGet<Statements>(`/accounting/statements${qs({ from, to })}`);
export const payablesPage = () =>
  apiGet<Serialized<{ rows: Payables; payments: SupplierPayments }>>("/accounting/payables");
export const expensesPage = () =>
  apiGet<Serialized<{ expenses: ExpenseRows; accounts: ExpenseAccounts }>>("/accounting/expenses");
export const listPeriods = () => apiGet<Serialized<Periods>>("/accounting/periods");
