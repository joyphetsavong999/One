// ກວດສະຕັອກພ້ອມຂາຍກ່ອນອອກບິນ (pure — ໃຊ້ໃນ recordSale ແລະໜ້າ POS)
// ພ້ອມຂາຍ = ສະຕັອກ − ຈຳນວນທີ່ໃບສັ່ງຂາຍຈອງໄວ້. ລວມທຸກແຖວຂອງສິນຄ້າດຽວກັນ (ມັດ + ເສັ້ນເສດ) ກ່ອນກວດ

export type Shortage = {
  productId: string;
  name: string;
  unitName: string; // ຫົວໜ່ວຍຖານ
  sellable: number;
  need: number;
};

const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** ລວມຈຳນວນ (ຫົວໜ່ວຍຖານ) ຕໍ່ສິນຄ້າ */
export function needByProduct(rows: { productId: string; qtyBase: number }[]): Map<string, number> {
  const need = new Map<string, number>();
  for (const r of rows) need.set(r.productId, round4((need.get(r.productId) ?? 0) + r.qtyBase));
  return need;
}

/** ສິນຄ້າທີ່ຕ້ອງການເກີນພ້ອມຂາຍ */
export function findShortages(
  need: Map<string, number>,
  products: { id: string; name: string; stockQty: number | string; unitName: string }[],
  reserved: Map<string, number>
): Shortage[] {
  const out: Shortage[] = [];
  for (const [productId, qty] of need) {
    const p = products.find((x) => x.id === productId);
    if (!p) continue;
    const sellable = round4(Number(p.stockQty) - (reserved.get(productId) ?? 0));
    if (qty > sellable + 1e-9) out.push({ productId, name: p.name, unitName: p.unitName, sellable, need: qty });
  }
  return out;
}

const fmt = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(n);

/**
 * ຂໍ້ຄວາມສຳລັບຜູ້ໃຊ້: ທຸກລາຍການໝົດ (ພ້ອມຂາຍ ≤ 0) → "ສິນຄ້າໝົດ ຂາຍບໍ່ໄດ້: ເຫຼັກ 12",
 * ນອກນັ້ນ → "ສະຕັອກບໍ່ພໍ: ເຫຼັກ 12 — ພ້ອມຂາຍ 5 ເສັ້ນ, ຂາຍ 90"
 */
export function shortageMessage(shortages: Shortage[]): string {
  if (shortages.every((s) => s.sellable <= 0)) return `ສິນຄ້າໝົດ ຂາຍບໍ່ໄດ້: ${shortages.map((s) => s.name).join(", ")}`;
  return `ສະຕັອກບໍ່ພໍ: ${shortages
    .map((s) => `${s.name} — ພ້ອມຂາຍ ${fmt(Math.max(s.sellable, 0))} ${s.unitName}, ຂາຍ ${fmt(s.need)}`)
    .join(" · ")}`;
}
