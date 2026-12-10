// ສ້າງລາຍການບັນທຶກປະຈຳວັນ (pure — ທົດສອບໄດ້). ຄິດເປັນ "ສະຕາງ" (cents) ກັນຜົນລວມເພີ້ຍ
import { ACC, moneyAccount } from "./accounts";

export type JLine = { account: string; debit: number; credit: number; note?: string };

export const toCents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

/** ຕັດແຖວ 0, ລວມແຖວບັນຊີດຽວກັນຝັ່ງດຽວກັນ, ປັດ 2 ຕຳແໜ່ງ */
export function normalize(lines: JLine[]): JLine[] {
  const map = new Map<string, { account: string; d: number; c: number; note?: string }>();
  for (const l of lines) {
    const d = toCents(l.debit);
    const c = toCents(l.credit);
    if (d < 0 || c < 0) throw new Error("NEGATIVE_LINE");
    if (d === 0 && c === 0) continue;
    const key = `${l.account}|${d > 0 ? "D" : "C"}|${l.note ?? ""}`;
    const cur = map.get(key) ?? { account: l.account, d: 0, c: 0, note: l.note };
    cur.d += d;
    cur.c += c;
    map.set(key, cur);
  }
  return [...map.values()].map((x) => ({ account: x.account, debit: fromCents(x.d), credit: fromCents(x.c), note: x.note }));
}

export function isBalanced(lines: JLine[]): boolean {
  const d = lines.reduce((s, l) => s + toCents(l.debit), 0);
  const c = lines.reduce((s, l) => s + toCents(l.credit), 0);
  return d === c && d > 0;
}

/** ແຖວ Dr/Cr ຈາກຈຳນວນທີ່ອາດຕິດລົບ: ບວກ = ຝັ່ງປົກກະຕິ, ລົບ = ສະຫຼັບຝັ່ງ */
function dr(account: string, amount: number, note?: string): JLine {
  return amount >= 0 ? { account, debit: amount, credit: 0, note } : { account, debit: 0, credit: -amount, note };
}
function cr(account: string, amount: number, note?: string): JLine {
  return dr(account, -amount, note);
}

/**
 * ຂາຍ: Dr ເງິນສົດ/ທະນາຄານ (ທີ່ຮັບ) + Dr ລູກໜີ້ (ສ່ວນຄ້າງ) / Cr ລາຍຮັບ (ຍອດຫຼັງສ່ວນຫຼຸດ)
 *       Dr ຕົ້ນທຶນຂາຍ / Cr ສິນຄ້າຄົງເຫຼືອ
 */
export function saleLines(s: {
  total: number;
  payments: { method: "CASH" | "TRANSFER" | "OTHER"; amount: number }[];
  cogs: number;
}): JLine[] {
  const paid = s.payments.reduce((sum, p) => sum + p.amount, 0);
  return normalize([
    ...s.payments.map((p) => dr(moneyAccount(p.method), p.amount)),
    dr(ACC.AR, s.total - paid),
    cr(ACC.SALES, s.total),
    dr(ACC.COGS, s.cogs),
    cr(ACC.INVENTORY, s.cogs),
  ]);
}

/** ຮັບຊຳລະໜີ້: Dr ເງິນສົດ/ທະນາຄານ / Cr ລູກໜີ້ (ຕິດລົບ = ຄືນເງິນ → ກັບຝັ່ງ) */
export function paymentLines(method: "CASH" | "TRANSFER" | "OTHER", amount: number): JLine[] {
  return normalize([dr(moneyAccount(method), amount), cr(ACC.AR, amount)]);
}

/**
 * ຮັບຄືນສິນຄ້າ: Dr ລາຍຮັບ (ຍອດບິນທີ່ຫຼຸດ) / Cr ເງິນສົດ ຫຼືທະນາຄານ (ຄືນເງິນ) + Cr ລູກໜີ້ (ໜີ້ທີ່ຫຼຸດ)
 *              Dr ສິນຄ້າຄົງເຫຼືອ (ຂອງທີ່ກັບເຂົ້າສະຕັອກ) + Dr ສະຕັອກເສຍຫາຍ 5201 (ຂອງເສຍ) / Cr ຕົ້ນທຶນຂາຍ
 */
export function returnLines(r: {
  oldTotal: number;
  oldPaid: number;
  newTotal: number;
  newPaid: number;
  refund: number; // ເງິນຄືນລູກຄ້າ
  /** ວິທີຄືນເງິນ (ບໍ່ລະບຸ = ເງິນສົດ) */
  refundMethod?: "CASH" | "TRANSFER" | "OTHER";
  costReturned: number; // ຕົ້ນທຶນຂອງທີ່ກັບເຂົ້າສະຕັອກ
  /** ຕົ້ນທຶນຂອງເສຍທີ່ບໍ່ກັບເຂົ້າສະຕັອກ */
  costScrapped?: number;
}): JLine[] {
  const arReduction = r.oldTotal - r.oldPaid - (r.newTotal - r.newPaid);
  const scrapped = r.costScrapped ?? 0;
  return normalize([
    dr(ACC.SALES, r.oldTotal - r.newTotal),
    cr(moneyAccount(r.refundMethod ?? "CASH"), r.refund),
    cr(ACC.AR, arReduction),
    dr(ACC.INVENTORY, r.costReturned),
    dr(ACC.STOCK_DIFF, scrapped),
    cr(ACC.COGS, r.costReturned + scrapped),
  ]);
}

/**
 * ຍົກເລີກບິນ: ກັບລາຍຮັບ — ສ່ວນທີ່ຍັງຄ້າງ ອອກຈາກລູກໜີ້, ສ່ວນທີ່ຈ່າຍແລ້ວ ຄືນເປັນເງິນສົດ/ໂອນ
 *              + ກັບຕົ້ນທຶນຂອງສ່ວນທີ່ຍັງບໍ່ໄດ້ຮັບຄືນ ເຂົ້າສະຕັອກ
 */
export function cancelLines(c: {
  total: number;
  costUnreturned: number;
  /** ເງິນທີ່ຄືນລູກຄ້າ (ບໍ່ລະບຸ = 0 → ເງິນທີ່ຮັບແລ້ວຄ້າງເປັນເຄຣດິດລູກຄ້າ ຄືເກົ່າ) */
  refund?: number;
  refundMethod?: "CASH" | "TRANSFER" | "OTHER";
}): JLine[] {
  const refund = c.refund ?? 0;
  return normalize([
    dr(ACC.SALES, c.total),
    cr(ACC.AR, c.total - refund),
    cr(moneyAccount(c.refundMethod ?? "CASH"), refund),
    dr(ACC.INVENTORY, c.costUnreturned),
    cr(ACC.COGS, c.costUnreturned),
  ]);
}

/** ຮັບເຄື່ອງເຂົ້າ: Dr ສິນຄ້າຄົງເຫຼືອ / Cr ເຈົ້າໜີ້ */
export function receiptLines(totalCost: number): JLine[] {
  return normalize([dr(ACC.INVENTORY, totalCost), cr(ACC.AP, totalCost)]);
}

/** ຈ່າຍຜູ້ສະໜອງ: Dr ເຈົ້າໜີ້ / Cr ເງິນສົດ/ທະນາຄານ */
export function supplierPaymentLines(method: "CASH" | "TRANSFER" | "OTHER", amount: number): JLine[] {
  return normalize([dr(ACC.AP, amount), cr(moneyAccount(method), amount)]);
}

/** ຄ່າໃຊ້ຈ່າຍ: Dr ບັນຊີຄ່າໃຊ້ຈ່າຍ / Cr ເງິນສົດ/ທະນາຄານ */
export function expenseLines(expenseAccount: string, method: "CASH" | "TRANSFER" | "OTHER", amount: number): JLine[] {
  return normalize([dr(expenseAccount, amount), cr(moneyAccount(method), amount)]);
}

/** ອະນຸມັດເງິນເດືອນ: Dr ເງິນເດືອນ / Cr ເງິນເດືອນຄ້າງຈ່າຍ */
export function payrollAccrualLines(total: number): JLine[] {
  return normalize([dr(ACC.SALARY, total), cr(ACC.PAYROLL_PAYABLE, total)]);
}

/** ຈ່າຍເງິນເດືອນ: Dr ເງິນເດືອນຄ້າງຈ່າຍ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
export function payrollPaymentLines(method: "CASH" | "TRANSFER" | "OTHER", total: number): JLine[] {
  return normalize([dr(ACC.PAYROLL_PAYABLE, total), cr(moneyAccount(method), total)]);
}

/** ປັບສະຕັອກ (ມູນຄ່າ = ຜົນຕ່າງ × ຕົ້ນທຶນ): ເພີ່ມ → Dr ສິນຄ້າ / Cr ສະຕັອກຂາດເກີນ, ຫຼຸດ → ກັບຝັ່ງ */
export function stockAdjustLines(value: number): JLine[] {
  return normalize([dr(ACC.INVENTORY, value), cr(ACC.STOCK_DIFF, value)]);
}

/** ເງິນສົດຂາດ (ຕິດລົບ) / ເກີນ (ບວກ) ຕອນປິດກະ */
export function cashDiffLines(diff: number): JLine[] {
  return normalize([dr(ACC.CASH, diff), cr(ACC.CASH_DIFF, diff)]);
}

/** ລາຍການກັບ (reversal): ສະຫຼັບ Dr/Cr ທຸກແຖວ */
export function reverseLines(lines: JLine[]): JLine[] {
  return lines.map((l) => ({ account: l.account, debit: l.credit, credit: l.debit, note: l.note }));
}

/**
 * ຍອດຍົກມາ: ສິນຊັບ (ເງິນສົດ, ທະນາຄານ, ລູກໜີ້, ສິນຄ້າ) − ໜີ້ສິນ (ເຈົ້າໜີ້) → ສ່ວນທີ່ເຫຼືອເປັນທຶນ
 */
export function openingLines(o: { cash: number; bank: number; ar: number; inventory: number; ap: number }): JLine[] {
  const equity = o.cash + o.bank + o.ar + o.inventory - o.ap;
  return normalize([
    dr(ACC.CASH, o.cash),
    dr(ACC.BANK, o.bank),
    dr(ACC.AR, o.ar),
    dr(ACC.INVENTORY, o.inventory),
    cr(ACC.AP, o.ap),
    cr(ACC.OPENING_EQUITY, equity),
  ]);
}

/** ຍອດຄົງເຫຼືອຕາມທຳມະຊາດຂອງບັນຊີ: ສິນຊັບ/ຄ່າໃຊ້ຈ່າຍ = Dr − Cr, ອື່ນໆ = Cr − Dr */
export function naturalBalance(type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE", debit: number, credit: number) {
  return type === "ASSET" || type === "EXPENSE" ? debit - credit : credit - debit;
}
