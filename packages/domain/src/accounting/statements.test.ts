import { describe, expect, it } from "vitest";
import { balanceSheet, profitAndLoss, trialBalance, type AccountInfo, type Sums } from "./statements";

const A: AccountInfo[] = [
  { id: "cash", code: "1101", name: "Cash", type: "ASSET" },
  { id: "inv", code: "1301", name: "Inventory", type: "ASSET" },
  { id: "ap", code: "2101", name: "AP", type: "LIABILITY" },
  { id: "eq", code: "3101", name: "Equity", type: "EQUITY" },
  { id: "sales", code: "4101", name: "Sales", type: "REVENUE" },
  { id: "cogs", code: "5101", name: "COGS", type: "EXPENSE" },
  { id: "rent", code: "5304", name: "Rent", type: "EXPENSE" },
];

// ຍອດຍົກມາ: ເງິນສົດ 1,000 + ສິນຄ້າ 5,000 / ເຈົ້າໜີ້ 2,000 + ທຶນ 4,000
// ຂາຍສົດ 3,000 ຕົ້ນທຶນ 1,800 · ຈ່າຍຄ່າເຊົ່າ 500
const sums: Sums = new Map([
  ["cash", { debit: 1000 + 3000, credit: 500 }],
  ["inv", { debit: 5000, credit: 1800 }],
  ["ap", { debit: 0, credit: 2000 }],
  ["eq", { debit: 0, credit: 4000 }],
  ["sales", { debit: 0, credit: 3000 }],
  ["cogs", { debit: 1800, credit: 0 }],
  ["rent", { debit: 500, credit: 0 }],
]);

describe("statements", () => {
  it("ງົບທົດລອງສົມດຸນ", () => {
    const tb = trialBalance(A, sums);
    expect(tb.balanced).toBe(true);
    expect(tb.totalDebit).toBe(3500 + 3200 + 1800 + 500);
  });
  it("ກຳໄລ = ລາຍຮັບ − ຄ່າໃຊ້ຈ່າຍ", () => {
    const pl = profitAndLoss(A, sums);
    expect(pl.revenue.total).toBe(3000);
    expect(pl.expenses.total).toBe(2300);
    expect(pl.netProfit).toBe(700);
  });
  it("ງົບດຸ່ນດ່ຽງ: ສິນຊັບ = ໜີ້ສິນ + ທຶນ + ກຳໄລ", () => {
    const bs = balanceSheet(A, sums);
    expect(bs.assets.total).toBe(3500 + 3200);
    expect(bs.totalLiabEquity).toBe(2000 + 4000 + 700);
    expect(bs.balanced).toBe(true);
  });
});
