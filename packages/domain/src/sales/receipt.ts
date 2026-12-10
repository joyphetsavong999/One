// ສະຫຼຸບການຈ່າຍເງິນສຳລັບພິມໃບບິນ (pure — ໃຊ້ໃນໜ້າພິມ, ທົດສອບໄດ້)

export type ReceiptPaymentInput = {
  method: "CASH" | "TRANSFER" | "OTHER";
  currency: "LAK" | "THB" | "USD";
  amount: number | string; // ຍອດທີ່ຕັດບິນ (LAK)
  amountForeign: number | string | null;
  exchangeRate: number | string | null;
  tendered: number | string | null; // ຍອດທີ່ຮັບແທ້ ໃນສະກຸນທີ່ຮັບ (null = ບິນເກົ່າ / ຮັບຊຳລະໜີ້)
  paidAt: Date | string;
};

export type ReceiptLine = {
  method: "CASH" | "TRANSFER" | "OTHER";
  currency: "LAK" | "THB" | "USD";
  /** ຍອດໃນສະກຸນທີ່ຮັບ (ສະກຸນຕ່າງປະເທດ) — null = ກີບ */
  foreign: number | null;
  rate: number | null;
  /** ຍອດເປັນກີບ */
  lak: number;
  /** ຊຳລະພາຍຫຼັງ (ຮັບຊຳລະໜີ້) — ສະແດງວັນທີ */
  later: boolean;
  paidAt: Date;
};

export type ReceiptSummary = {
  /** ການຈ່າຍຕອນຂາຍ */
  atSale: ReceiptLine[];
  /** ຊຳລະພາຍຫຼັງ */
  later: ReceiptLine[];
  /** ຮັບມາຕອນຂາຍ (ລວມເງິນທອນ) */
  received: number;
  change: number;
  outstanding: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
/** ການຈ່າຍພາຍໃນ 10 ນາທີຫຼັງສ້າງບິນ ຖືວ່າເປັນການຈ່າຍຕອນຂາຍ */
const AT_SALE_MS = 10 * 60 * 1000;

export function receiptSummary(sale: {
  createdAt: Date | string;
  total: number | string;
  paidAmount: number | string;
  changeLak?: number | string | null;
  payments: ReceiptPaymentInput[];
}): ReceiptSummary {
  const created = new Date(sale.createdAt).getTime();
  const change = r2(Number(sale.changeLak ?? 0));
  const lines = sale.payments.map((p): ReceiptLine => {
    const paidAt = new Date(p.paidAt);
    const later = paidAt.getTime() - created > AT_SALE_MS;
    const rate = p.exchangeRate == null ? null : Number(p.exchangeRate);
    const tendered = p.tendered == null ? null : Number(p.tendered);
    if (p.currency === "LAK") {
      return { method: p.method, currency: p.currency, foreign: null, rate: null, lak: r2(tendered ?? Number(p.amount)), later, paidAt };
    }
    const foreign = tendered ?? (p.amountForeign == null ? null : Number(p.amountForeign));
    const lak = foreign != null && rate ? r2(foreign * rate) : r2(Number(p.amount));
    return { method: p.method, currency: p.currency, foreign, rate, lak, later, paidAt };
  });
  const atSale = lines.filter((l) => !l.later);
  const paidAtSale = r2(
    sale.payments.filter((_, i) => !lines[i].later).reduce((s, p) => s + Number(p.amount), 0)
  );
  return {
    atSale,
    later: lines.filter((l) => l.later),
    received: r2(paidAtSale + change),
    change,
    outstanding: r2(Math.max(Number(sale.total) - Number(sale.paidAmount), 0)),
  };
}
