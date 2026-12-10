export type ShiftPayment = {
  method: "CASH" | "TRANSFER" | "OTHER";
  currency: "LAK" | "THB" | "USD";
  amount: number; // ແປງເປັນ LAK ແລ້ວ (ຄືນເງິນ = ຕິດລົບ)
  amountForeign: number | null; // ຕາມສະກຸນທີ່ຮັບ (ຖ້າບໍ່ແມ່ນ LAK)
};

export type ShiftSummary = {
  /** ເງິນສົດຮັບ − ຄືນ ລະຫວ່າງກະ (ແປງເປັນ LAK) */
  cashInLak: number;
  /** ເງິນສົດແຍກຕາມສະກຸນ (ຕາມຈຳນວນທີ່ຮັບຈິງ) — ໃຊ້ນັບລິ້ນຊັກ */
  cashByCurrency: Record<"LAK" | "THB" | "USD", number>;
  /** ເງິນໂອນ (ບໍ່ຢູ່ໃນລິ້ນຊັກ) */
  transferLak: number;
  /** ລະບົບຄິດວ່າຄວນມີໃນລິ້ນຊັກ (LAK) = ຕັ້ງຕົ້ນ + ເງິນສົດຮັບ − ຄືນ */
  expectedCash: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** ສະຫຼຸບກະ: ສະເພາະການຊຳລະຂອງພະນັກງານຄົນນັ້ນ ລະຫວ່າງເປີດ–ປິດກະ */
export function summarizeShift(openingCash: number, payments: ShiftPayment[]): ShiftSummary {
  const cashByCurrency = { LAK: 0, THB: 0, USD: 0 };
  let cashInLak = 0;
  let transferLak = 0;
  for (const p of payments) {
    if (p.method === "CASH") {
      cashInLak += p.amount;
      cashByCurrency[p.currency] += p.currency === "LAK" ? p.amount : (p.amountForeign ?? 0);
    } else {
      transferLak += p.amount;
    }
  }
  return {
    cashInLak: r2(cashInLak),
    cashByCurrency: { LAK: r2(cashByCurrency.LAK), THB: r2(cashByCurrency.THB), USD: r2(cashByCurrency.USD) },
    transferLak: r2(transferLak),
    expectedCash: r2(openingCash + cashInLak),
  };
}

/** ເງິນຂາດ (ຕິດລົບ) / ເກີນ (ບວກ) ຕອນປິດກະ */
export function shiftDifference(expectedCash: number, closingCash: number): number {
  return r2(closingCash - expectedCash);
}
