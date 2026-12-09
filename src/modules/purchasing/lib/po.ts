// ກົດຂອງໃບສັ່ງຊື້ (pure — ທົດສອບໄດ້)

type Line = { qty: number | { toString(): string }; qtyReceived: number | { toString(): string } };

export function remainingToReceive(line: Line): number {
  return Math.max(Number(line.qty) - Number(line.qtyReceived), 0);
}

/** ສະຖານະ PO ຫຼັງຮັບເຄື່ອງ: ຄົບທຸກລາຍການ = RECEIVED, ບາງສ່ວນ = PARTIAL */
export function poStatusAfterReceipt(lines: Line[]): "ORDERED" | "PARTIAL" | "RECEIVED" {
  if (lines.every((l) => remainingToReceive(l) <= 1e-9)) return "RECEIVED";
  return lines.some((l) => Number(l.qtyReceived) > 1e-9) ? "PARTIAL" : "ORDERED";
}

/**
 * ແນະນຳສັ່ງຊື້: ສິນຄ້າທີ່ (ສະຕັອກ + ກຳລັງສັ່ງ) < ຈຸດສັ່ງຊື້.
 * ຈຳນວນແນະນຳ = ເຕີມໃຫ້ຮອດ 2 ເທົ່າຂອງຈຸດສັ່ງຊື້ (ກັນສັ່ງຖີ່ເກີນໄປ) — ຫົວໜ່ວຍຖານ, ປັດຂຶ້ນ
 */
export function reorderSuggestion(stock: number, onOrder: number, minStock: number): number {
  if (minStock <= 0) return 0;
  const have = Math.max(stock, 0) + onOrder;
  if (have >= minStock) return 0;
  return Math.ceil(minStock * 2 - have);
}
