/**
 * ຕົ້ນທຶນສະເລ່ຍແບບຖ່ວງນ້ຳໜັກ ຫຼັງຮັບສິນຄ້າເຂົ້າ (ຕໍ່ຫົວໜ່ວຍຖານ).
 * ສະຕັອກເດີມຕິດລົບ ໃຫ້ຖືວ່າ 0 (ບໍ່ໃຫ້ສ່ວນຕິດລົບດຶງຕົ້ນທຶນ).
 */
export function weightedAverageCost(
  oldQty: number,
  oldCost: number,
  inQty: number,
  inTotalCost: number
): number {
  if (inQty <= 0) return oldCost;
  const base = Math.max(oldQty, 0);
  return (base * oldCost + inTotalCost) / (base + inQty);
}
