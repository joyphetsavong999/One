// ກົດຂອງຮອບນັບສະຕັອກ (pure)

export type CountLine = { systemQty: number; countedQty: number | null; currentQty?: number };

/**
 * ສະຫຼຸບຮອບນັບ: ນັບແລ້ວຈັກລາຍການ, ຕ່າງຈັກລາຍການ, ຜົນຕ່າງລວມ (ບວກ/ລົບ).
 * ຜົນຕ່າງ = ນັບໄດ້ − ສະຕັອກປັດຈຸບັນ (ຖ້າມີ) ຫຼື ສະຕັອກຕອນເລີ່ມນັບ
 */
export function summarizeCount(lines: CountLine[]) {
  let counted = 0;
  let differing = 0;
  let plus = 0;
  let minus = 0;
  for (const l of lines) {
    if (l.countedQty === null) continue;
    counted += 1;
    const diff = l.countedQty - (l.currentQty ?? l.systemQty);
    if (Math.abs(diff) > 1e-9) {
      differing += 1;
      if (diff > 0) plus += diff;
      else minus += diff;
    }
  }
  return { total: lines.length, counted, differing, plus, minus };
}

/** ສະຕັອກປ່ຽນລະຫວ່າງນັບ (ມີຂາຍ/ຮັບເຂົ້າຫຼັງເລີ່ມນັບ) — ຄວນກວດຄືນກ່ອນປັບ */
export function movedDuringCount(line: { systemQty: number; currentQty: number }): boolean {
  return Math.abs(line.currentQty - line.systemQty) > 1e-9;
}
