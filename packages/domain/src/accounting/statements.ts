// ງົບການເງິນ (pure) ຈາກຍອດ Dr/Cr ລວມຕໍ່ບັນຊີ
import { naturalBalance } from "./journal";

export type AccountInfo = {
  id: string;
  code: string;
  name: string;
  type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
};
export type Sums = Map<string, { debit: number; credit: number }>;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** ງົບທົດລອງ: ທຸກບັນຊີທີ່ມີລາຍການ — ລວມ Dr ຕ້ອງ = ລວມ Cr */
export function trialBalance(accounts: AccountInfo[], sums: Sums) {
  const rows = accounts
    .filter((a) => sums.has(a.id))
    .map((a) => {
      const s = sums.get(a.id)!;
      const net = r2(s.debit - s.credit);
      return { ...a, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
  const totalDebit = r2(rows.reduce((s, r) => s + r.debit, 0));
  const totalCredit = r2(rows.reduce((s, r) => s + r.credit, 0));
  return { rows, totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.005 };
}

function section(accounts: AccountInfo[], sums: Sums, type: AccountInfo["type"]) {
  const rows = accounts
    .filter((a) => a.type === type && sums.has(a.id))
    .map((a) => ({ ...a, amount: r2(naturalBalance(a.type, sums.get(a.id)!.debit, sums.get(a.id)!.credit)) }))
    .filter((r) => Math.abs(r.amount) >= 0.005)
    .sort((a, b) => a.code.localeCompare(b.code));
  return { rows, total: r2(rows.reduce((s, r) => s + r.amount, 0)) };
}

/** ງົບກຳໄລ-ຂາດທຶນ ຂອງຊ່ວງເວລາ */
export function profitAndLoss(accounts: AccountInfo[], sums: Sums) {
  const revenue = section(accounts, sums, "REVENUE");
  const expenses = section(accounts, sums, "EXPENSE");
  return { revenue, expenses, netProfit: r2(revenue.total - expenses.total) };
}

/** ງົບດຸ່ນດ່ຽງ ຮອດວັນທີ: ສິນຊັບ = ໜີ້ສິນ + ທຶນ + ກຳໄລສະສົມທີ່ຍັງບໍ່ປິດ */
export function balanceSheet(accounts: AccountInfo[], sums: Sums) {
  const assets = section(accounts, sums, "ASSET");
  const liabilities = section(accounts, sums, "LIABILITY");
  const equity = section(accounts, sums, "EQUITY");
  const earnings = profitAndLoss(accounts, sums).netProfit;
  const totalLiabEquity = r2(liabilities.total + equity.total + earnings);
  return { assets, liabilities, equity, earnings, totalLiabEquity, balanced: Math.abs(assets.total - totalLiabEquity) < 0.005 };
}
