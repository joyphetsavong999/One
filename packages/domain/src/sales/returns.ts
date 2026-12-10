// ສູດຄິດຍອດຮັບຄືນ (pure) — ໃຊ້ຮ່ວມ ໜ້າຈໍ (ຕົວຢ່າງກ່ອນຢືນຢັນ) + api (ບັນທຶກຈິງ)

const r2 = (n: number) => Math.round(n * 100) / 100;

export type ReturnPreview = {
  /** ມູນຄ່າສິນຄ້າທີ່ຄືນ (ລາຄາຂາຍ) */
  returnAmount: number;
  newSubtotal: number;
  /** ຍອດບິນໃໝ່ = ຍອດກ່ອນສ່ວນຫຼຸດໃໝ່ − ສ່ວນຫຼຸດ (ບໍ່ຕ່ຳກວ່າ 0) */
  newTotal: number;
  /** ເງິນທີ່ຕ້ອງຄືນ = ສ່ວນທີ່ຈ່າຍໄວ້ເກີນຍອດບິນໃໝ່ */
  refund: number;
  newPaid: number;
  /** ໜີ້ທີ່ຫຼຸດລົງ (ບິນຕິດໜີ້) */
  debtReduction: number;
};

/**
 * ຄືນສິນຄ້າ → ຍອດບິນໃໝ່, ເງິນຄືນ, ໜີ້ທີ່ຫຼຸດ.
 * ຫຼຸດໜີ້ກ່ອນ: ເງິນຄືນສະເພາະສ່ວນທີ່ລູກຄ້າຈ່າຍໄວ້ເກີນຍອດບິນໃໝ່
 */
export function previewReturn(
  sale: { subtotal: number; discount: number; total: number; paidAmount: number },
  items: { unitPrice: number; qty: number }[]
): ReturnPreview {
  const returnAmount = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const newSubtotal = sale.subtotal - returnAmount;
  const newTotal = Math.max(newSubtotal - sale.discount, 0);
  const refund = Math.max(sale.paidAmount - newTotal, 0);
  const newPaid = sale.paidAmount - refund;
  const debtReduction = sale.total - sale.paidAmount - (newTotal - newPaid);
  return {
    returnAmount: r2(returnAmount),
    newSubtotal: r2(newSubtotal),
    newTotal: r2(newTotal),
    refund: r2(refund),
    newPaid: r2(newPaid),
    debtReduction: r2(debtReduction),
  };
}
