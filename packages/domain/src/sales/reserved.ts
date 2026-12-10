import type { Db } from "../db";

/**
 * ຈຳນວນທີ່ໃບສັ່ງຂາຍຈອງໄວ້ (ຫົວໜ່ວຍຖານ) ຕໍ່ສິນຄ້າ = ສ່ວນທີ່ຍັງບໍ່ໄດ້ອອກບິນ ຂອງໃບ OPEN/PARTIAL
 * excludeOrderId: ບໍ່ນັບໃບນີ້ (ຕອນອອກບິນຈາກໃບນັ້ນເອງ)
 */
export async function reservedByProduct(
  db: Db,
  productIds?: string[],
  excludeOrderId?: string
): Promise<Map<string, number>> {
  const items = await db.salesOrderItem.findMany({
    where: {
      ...(productIds ? { productId: { in: productIds } } : {}),
      order: { status: { in: ["OPEN", "PARTIAL"] }, ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}) },
    },
    select: { productId: true, qty: true, qtyBase: true, deliveredQty: true },
  });
  const map = new Map<string, number>();
  for (const it of items) {
    const qty = Number(it.qty);
    const left = qty > 0 ? (Number(it.qtyBase) * (qty - Number(it.deliveredQty))) / qty : 0;
    if (left > 1e-9) map.set(it.productId, (map.get(it.productId) ?? 0) + left);
  }
  return map;
}
