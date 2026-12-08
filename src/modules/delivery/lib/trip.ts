// logic ລ້ວນຂອງການຂົນສົ່ງ (ທົດສອບໃນ trip.test.ts)

export type StopState = "PENDING" | "DELIVERED" | "FAILED";

/** ນ້ຳໜັກບິນ (kg): ໃຊ້ນ້ຳໜັກຊັ່ງຈິງຖ້າມີ, ບໍ່ດັ່ງນັ້ນ ຈຳນວນ (ຫົວໜ່ວຍຖານ) × ນ້ຳໜັກ/ຫົວໜ່ວຍ */
export function saleWeight(
  items: { qtyBase: number; returnedQty?: number; weightActual?: number | null; weightPerUnit?: number | null; qty?: number }[]
): number {
  let w = 0;
  for (const it of items) {
    if (it.weightActual != null && it.weightActual > 0) w += it.weightActual;
    else if (it.weightPerUnit) w += Math.max(it.qtyBase, 0) * it.weightPerUnit;
  }
  return Math.round(w * 100) / 100;
}

/** ຖ້ຽວຈົບເມື່ອບໍ່ມີຈຸດທີ່ລໍຖ້າ */
export function isTripFinished(stops: { status: StopState }[]): boolean {
  return stops.length > 0 && stops.every((s) => s.status !== "PENDING");
}

/** ລຳດັບຈຸດສົ່ງ: ຕາມລຳດັບທີ່ເລືອກ ເລີ່ມ 1 (ຕັດຊ້ຳ) */
export function sequenceStops(saleIds: string[]): { saleId: string; seq: number }[] {
  return [...new Set(saleIds)].map((saleId, i) => ({ saleId, seq: i + 1 }));
}

/** ລິ້ງນຳທາງ Google Maps ຈາກທີ່ຢູ່ (ຂໍ້ຄວາມ) */
export function mapsLink(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}
