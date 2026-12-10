import { describe, expect, it } from "vitest";
import { ACC } from "./accounts";
import {
  cancelLines,
  cashDiffLines,
  expenseLines,
  isBalanced,
  normalize,
  openingLines,
  paymentLines,
  receiptLines,
  returnLines,
  reverseLines,
  saleLines,
  stockAdjustLines,
  supplierPaymentLines,
} from "./journal";

const sum = (lines: { debit: number; credit: number }[], k: "debit" | "credit") => lines.reduce((s, l) => s + l[k], 0);
const bal = (lines: { account: string; debit: number; credit: number }[], acc: string) =>
  lines.filter((l) => l.account === acc).reduce((s, l) => s + l.debit - l.credit, 0);

describe("journal builders always balance", () => {
  it("ຂາຍຈ່າຍຜະສົມ ສົດ+ໂອນ", () => {
    const l = saleLines({ total: 100000, payments: [{ method: "CASH", amount: 60000 }, { method: "TRANSFER", amount: 40000 }], cogs: 66666.67 });
    expect(isBalanced(l)).toBe(true);
    expect(bal(l, ACC.CASH)).toBe(60000);
    expect(bal(l, ACC.BANK)).toBe(40000);
    expect(bal(l, ACC.AR)).toBe(0);
    expect(bal(l, ACC.SALES)).toBe(-100000);
    expect(bal(l, ACC.COGS)).toBeCloseTo(66666.67, 2);
  });
  it("ຂາຍຕິດໜີ້ບາງສ່ວນ → ລູກໜີ້", () => {
    const l = saleLines({ total: 200000, payments: [{ method: "CASH", amount: 50000 }], cogs: 120000 });
    expect(isBalanced(l)).toBe(true);
    expect(bal(l, ACC.AR)).toBe(150000);
  });
  it("ຮັບຊຳລະ / ຄືນເງິນ (ຕິດລົບ)", () => {
    expect(isBalanced(paymentLines("CASH", 150000))).toBe(true);
    const refund = paymentLines("CASH", -40000);
    expect(isBalanced(refund)).toBe(true);
    expect(bal(refund, ACC.CASH)).toBe(-40000);
  });
  it("ຮັບຄືນ: ລາຍຮັບຫຼຸດ = ເງິນຄືນ + ໜີ້ຫຼຸດ", () => {
    // ບິນ 100,000 ຈ່າຍຄົບ, ຄືນ 40,000 → ຄືນເງິນສົດ 40,000
    const l = returnLines({ oldTotal: 100000, oldPaid: 100000, newTotal: 60000, newPaid: 60000, refund: 40000, costReturned: 26666.67 });
    expect(isBalanced(l)).toBe(true);
    expect(bal(l, ACC.SALES)).toBe(40000);
    expect(bal(l, ACC.CASH)).toBe(-40000);
    expect(bal(l, ACC.AR)).toBe(0);
    // ບິນຕິດໜີ້ທັງໝົດ ຄືນ 30,000 → ຫຼຸດໜີ້
    const credit = returnLines({ oldTotal: 100000, oldPaid: 0, newTotal: 70000, newPaid: 0, refund: 0, costReturned: 0 });
    expect(isBalanced(credit)).toBe(true);
    expect(bal(credit, ACC.AR)).toBe(-30000);
  });
  it("ຮັບຄືນ: ຄືນເງິນໂອນ → ທະນາຄານ; ຂອງເສຍ → 5201 ບໍ່ເຂົ້າສະຕັອກ", () => {
    const l = returnLines({ oldTotal: 100000, oldPaid: 100000, newTotal: 50000, newPaid: 50000, refund: 50000, refundMethod: "TRANSFER", costReturned: 20000, costScrapped: 10000 });
    expect(isBalanced(l)).toBe(true);
    expect(bal(l, ACC.BANK)).toBe(-50000);
    expect(bal(l, ACC.CASH)).toBe(0);
    expect(bal(l, ACC.INVENTORY)).toBe(20000);
    expect(bal(l, ACC.STOCK_DIFF)).toBe(10000);
    expect(bal(l, ACC.COGS)).toBe(-30000);
  });
  it("ຍົກເລີກ / ຮັບເຄື່ອງ / ຈ່າຍຜູ້ສະໜອງ / ຄ່າໃຊ້ຈ່າຍ / ປັບສະຕັອກ / ກະ", () => {
    for (const l of [
      cancelLines({ total: 60000, costUnreturned: 40000 }),
      cancelLines({ total: 60000, costUnreturned: 40000, refund: 60000, refundMethod: "CASH" }),
      cancelLines({ total: 300000, costUnreturned: 0, refund: 50000, refundMethod: "TRANSFER" }),
      receiptLines(400000),
      supplierPaymentLines("TRANSFER", 400000),
      expenseLines(ACC.EXP_RENT, "CASH", 1500000),
      stockAdjustLines(-13333.33),
      stockAdjustLines(6000),
      cashDiffLines(-14000),
      cashDiffLines(1000),
    ]) {
      expect(isBalanced(l)).toBe(true);
      expect(sum(l, "debit")).toBeCloseTo(sum(l, "credit"), 2);
    }
  });
  it("ຍອດຍົກມາ: ທຶນ = ສິນຊັບ − ໜີ້ສິນ", () => {
    const l = openingLines({ cash: 5000000, bank: 20000000, ar: 3000000, inventory: 50000000, ap: 8000000 });
    expect(isBalanced(l)).toBe(true);
    expect(bal(l, ACC.OPENING_EQUITY)).toBe(-70000000);
  });
  it("ລາຍການກັບ ຫັກລ້າງກັນໄດ້ພໍດີ", () => {
    const l = saleLines({ total: 80000, payments: [{ method: "TRANSFER", amount: 30000 }], cogs: 50000 });
    const both = normalize([...l, ...reverseLines(l)]);
    for (const acc of new Set(l.map((x) => x.account))) expect(bal(both, acc)).toBeCloseTo(0, 2);
  });
  it("ຍອດ 0 ບໍ່ສົມດຸນ (ກັນບັນທຶກລາຍການເປົ່າ)", () => {
    expect(isBalanced(normalize([{ account: ACC.CASH, debit: 0, credit: 0 }]))).toBe(false);
  });
});

describe("payroll lines", () => {
  it("accrual and payment balance and clear the payable", async () => {
    const { payrollAccrualLines, payrollPaymentLines, isBalanced } = await import("./journal");
    const a = payrollAccrualLines(3_000_000);
    const p = payrollPaymentLines("TRANSFER", 3_000_000);
    expect(isBalanced(a) && isBalanced(p)).toBe(true);
    const payable = [...a, ...p].filter((l) => l.account === "2201").reduce((s, l) => s + l.debit - l.credit, 0);
    expect(payable).toBe(0);
    expect(p.find((l) => l.credit > 0)?.account).toBe("1102");
  });
});

describe("cancelLines with refund", () => {
  it("paid bill: Dr sales / Cr cash, AR untouched", () => {
    const l = cancelLines({ total: 100000, costUnreturned: 60000, refund: 100000, refundMethod: "CASH" });
    expect(l.find((x) => x.account === ACC.CASH)?.credit).toBe(100000);
    expect(l.find((x) => x.account === ACC.AR)).toBeUndefined();
    expect(isBalanced(l)).toBe(true);
  });
  it("partly paid by transfer: AR for the unpaid part, bank for the refund", () => {
    const l = cancelLines({ total: 300000, costUnreturned: 0, refund: 50000, refundMethod: "TRANSFER" });
    expect(l.find((x) => x.account === ACC.AR)?.credit).toBe(250000);
    expect(l.find((x) => x.account === ACC.BANK)?.credit).toBe(50000);
    expect(isBalanced(l)).toBe(true);
  });
});
