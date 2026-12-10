// ຕົວຢ່າງຜົນຂອງການຍົກເລີກບິນ (pure — ໜ້າເວັບ ແລະ server ໃຊ້ສູດດຽວກັນ)

type Num = number | string | { toString(): string };

export type CancelPreview = {
  /** ເງິນທີ່ຕ້ອງຄືນລູກຄ້າ (ທີ່ຮ້ານຍັງຖືຢູ່ = ຈ່າຍແລ້ວ ຫັກເງິນທີ່ເຄີຍຄືນຕອນຮັບຄືນສິນຄ້າ) */
  refund: number;
  /** ໜີ້ທີ່ຖືກຍົກເລີກ (ຍັງບໍ່ໄດ້ຈ່າຍ) */
  debtCancelled: number;
  /** ຕົ້ນທຶນຂອງສ່ວນທີ່ຍັງບໍ່ໄດ້ຮັບຄືນ (ກັບເຂົ້າສະຕັອກ) */
  costUnreturned: number;
  /** ສະຕັອກທີ່ກັບຄືນ ຕໍ່ແຖວ (ຫົວໜ່ວຍຖານ) */
  backQtyBase: number[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function previewCancel(sale: {
  total: Num;
  paidAmount: Num;
  items: { qty: Num; returnedQty: Num; qtyBase: Num; costBase: Num }[];
}): CancelPreview {
  const total = Number(sale.total);
  const paid = Math.max(Number(sale.paidAmount), 0);
  const backQtyBase = sale.items.map((it) => {
    const qty = Number(it.qty);
    const notReturned = qty > 0 ? (qty - Number(it.returnedQty)) / qty : 0;
    return Math.round(Number(it.qtyBase) * notReturned * 10000) / 10000;
  });
  const costUnreturned = r2(sale.items.reduce((s, it, i) => s + r2(Number(it.costBase) * backQtyBase[i]), 0));
  return {
    refund: r2(Math.min(paid, total)),
    debtCancelled: r2(Math.max(total - paid, 0)),
    costUnreturned,
    backQtyBase,
  };
}
