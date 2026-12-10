// ກວດລາຄາ / ສ່ວນຫຼຸດຂອງບິນ POS (pure). ຕົ້ນທຶນໃຊ້ທີ່ server ເທົ່ານັ້ນ — ຂໍ້ຄວາມບໍ່ບອກຕົວເລກຕົ້ນທຶນ

export type ReviewLine = {
  name: string;
  qty: number;
  unitPrice: number; // ລາຄາທີ່ຂາຍ
  listPrice: number; // ລາຄາປົກກະຕິ (ຕາມລະດັບລູກຄ້າ ຫຼືໃບສະເໜີ)
  unitCost: number; // ຕົ້ນທຶນຕໍ່ຫົວໜ່ວຍທີ່ຂາຍ (0 = ບໍ່ຮູ້ → ບໍ່ກວດ)
};

export type PriceReview = {
  listTotal: number;
  total: number;
  /** ສ່ວນຫຼຸດລວມ (%) ທຽບລາຄາປົກກະຕິ — ຂຶ້ນລາຄາຫັກລ້າງກັບສ່ວນຫຼຸດ */
  discountPct: number;
  overLimit: boolean;
  /** ແຖວທີ່ລາຄາຕ່ຳກວ່າຕົ້ນທຶນ */
  belowCost: string[];
  /** ຍອດທັງບິນ (ຫຼັງສ່ວນຫຼຸດທ້າຍບິນ) ຕ່ຳກວ່າຕົ້ນທຶນລວມ */
  billBelowCost: boolean;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** % ສ່ວນຫຼຸດລວມ (ໃຊ້ຮ່ວມໜ້າ POS) */
export function discountPctOf(listTotal: number, total: number): number {
  return listTotal > 0 ? r2(((listTotal - total) / listTotal) * 100) : 0;
}

export function reviewPrices(lines: ReviewLine[], billDiscount: number, maxPct: number): PriceReview {
  const listTotal = r2(lines.reduce((s, l) => s + l.qty * l.listPrice, 0));
  const total = r2(lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) - billDiscount);
  const cost = lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
  const discountPct = discountPctOf(listTotal, total);
  return {
    listTotal,
    total,
    discountPct,
    overLimit: discountPct > maxPct + 1e-9,
    belowCost: [...new Set(lines.filter((l) => l.unitCost > 0 && l.unitPrice < l.unitCost - 0.005).map((l) => l.name))],
    billBelowCost: cost > 0 && total < r2(cost) - 0.005,
  };
}

export const needsApproval = (r: PriceReview) => r.overLimit || r.belowCost.length > 0 || r.billBelowCost;

/** ຂໍ້ຄວາມສຳລັບຜູ້ໃຊ້ (ບໍ່ບອກຕົ້ນທຶນ) */
export function priceIssueMessage(r: PriceReview, maxPct: number): string {
  const parts: string[] = [];
  if (r.overLimit) parts.push(`ສ່ວນຫຼຸດລວມ ${r.discountPct}% ເກີນ ${maxPct}%`);
  if (r.belowCost.length) parts.push(`ລາຄາ ${r.belowCost.join(", ")} ຕ່ຳກວ່າຕົ້ນທຶນ`);
  else if (r.billBelowCost) parts.push("ຍອດບິນຕ່ຳກວ່າຕົ້ນທຶນ");
  return parts.join(" · ");
}
