// ສູດຕັດໜີ້ (pure, ບໍ່ import prisma) — ໃຊ້ຮ່ວມ ໜ້າຈໍ (ຕົວຢ່າງ) + api (ບັນທຶກຈິງ)

const toC = (n: number) => Math.round(n * 100);
const fromC = (c: number) => c / 100;

export type OpenBill = { saleId: string; createdAt: Date | string; outstanding: number };
export type Allocation = { saleId: string; amount: number };

/**
 * ຕັດໜີ້ເກົ່າສຸດກ່ອນ (FIFO). ຄິດເປັນສະຕາງ ກັນເສດເພີ້ຍ. ບໍ່ຕັດເກີນຍອດຄ້າງຂອງແຕ່ລະບິນ.
 * change = ສ່ວນທີ່ເກີນຍອດຄ້າງທັງໝົດ
 */
export function allocateFifo(bills: OpenBill[], amountLak: number): { allocations: Allocation[]; applied: number; change: number } {
  const sorted = [...bills].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.saleId.localeCompare(b.saleId)
  );
  let left = Math.max(toC(amountLak), 0);
  const allocations: Allocation[] = [];
  for (const b of sorted) {
    if (left <= 0) break;
    const owe = toC(b.outstanding);
    if (owe <= 0) continue;
    const take = Math.min(owe, left);
    allocations.push({ saleId: b.saleId, amount: fromC(take) });
    left -= take;
  }
  const applied = allocations.reduce((s, a) => s + toC(a.amount), 0);
  return { allocations, applied: fromC(applied), change: fromC(left) };
}

/**
 * ແບ່ງຍອດສະກຸນຕ່າງປະເທດທີ່ຮັບ ຕາມສັດສ່ວນຂອງເງິນກີບທີ່ຕັດແຕ່ລະບິນ.
 * ສ່ວນເສດຈາກການປັດ ລົງລາຍການສຸດທ້າຍ (ລວມກັນເທົ່າຍອດທີ່ໃຊ້ຈິງ)
 */
export function splitForeign(amounts: number[], totalLak: number, foreignReceived: number): number[] {
  if (amounts.length === 0 || totalLak <= 0) return amounts.map(() => 0);
  // ຍອດຕ່າງປະເທດທີ່ໃຊ້ຕັດໜີ້ (ສ່ວນທີ່ເຫຼືອເປັນເງິນທອນ)
  const used = toC((foreignReceived * amounts.reduce((s, a) => s + a, 0)) / totalLak);
  const parts = amounts.map((a) => Math.floor((used * a) / amounts.reduce((s, x) => s + x, 0)));
  parts[parts.length - 1] += used - parts.reduce((s, p) => s + p, 0);
  return parts.map(fromC);
}

export type AgingBuckets = { d0_30: number; d31_60: number; d61: number };

/** ອາຍຸໜີ້ຕາມວັນທີ່ອອກບິນ: 0–30 / 31–60 / > 60 ວັນ (ຍອດຄ້າງ) */
export function agingBuckets(bills: OpenBill[], now = new Date()): AgingBuckets {
  const b = { d0_30: 0, d31_60: 0, d61: 0 };
  for (const x of bills) {
    const days = Math.floor((now.getTime() - new Date(x.createdAt).getTime()) / 86_400_000);
    const key = days <= 30 ? "d0_30" : days <= 60 ? "d31_60" : "d61";
    b[key] = fromC(toC(b[key]) + toC(x.outstanding));
  }
  return b;
}
