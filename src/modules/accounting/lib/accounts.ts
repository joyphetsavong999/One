// ລະຫັດບັນຊີຂອງລະບົບ (ສ້າງໂດຍ migration 20261209130000_accounting) — ໃຊ້ລົງບັນຊີອັດຕະໂນມັດ
export const ACC = {
  CASH: "1101",
  BANK: "1102",
  AR: "1201",
  INVENTORY: "1301",
  AP: "2101",
  PAYROLL_PAYABLE: "2201",
  OPENING_EQUITY: "3101",
  RETAINED: "3201",
  SALES: "4101",
  COGS: "5101",
  STOCK_DIFF: "5201",
  CASH_DIFF: "5202",
  EXP_TRANSPORT: "5301",
  EXP_LABOR: "5302",
  EXP_UTILITIES: "5303",
  EXP_RENT: "5304",
  EXP_OTHER: "5399",
  SALARY: "5401",
} as const;

export type AccCode = (typeof ACC)[keyof typeof ACC];

/** ເງິນສົດ → 1101, ໂອນ/ອື່ນໆ → 1102 */
export function moneyAccount(method: "CASH" | "TRANSFER" | "OTHER"): string {
  return method === "CASH" ? ACC.CASH : ACC.BANK;
}
