// ກົດຂອງໃບສັ່ງຂາຍ (pure — ທົດສອບໄດ້)

type Line = { qty: number | { toString(): string }; deliveredQty: number | { toString(): string } };

/** ຈຳນວນທີ່ຍັງບໍ່ໄດ້ອອກບິນ (ຫົວໜ່ວຍທີ່ສັ່ງ) */
export function remainingQty(line: Line): number {
  return Math.max(Number(line.qty) - Number(line.deliveredQty), 0);
}

/** ສະຖານະໃບສັ່ງຂາຍຫຼັງອອກບິນ: ຄົບທຸກລາຍການ = DELIVERED, ມີບາງສ່ວນ = PARTIAL, ຍັງບໍ່ມີ = OPEN */
export function orderStatusAfter(lines: Line[]): "OPEN" | "PARTIAL" | "DELIVERED" {
  const anyDelivered = lines.some((l) => Number(l.deliveredQty) > 1e-9);
  const allDone = lines.every((l) => remainingQty(l) <= 1e-9);
  if (allDone) return "DELIVERED";
  return anyDelivered ? "PARTIAL" : "OPEN";
}
