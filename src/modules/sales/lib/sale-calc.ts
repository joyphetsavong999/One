// ສູດຄິດເງິນຂອງບິນຂາຍ — ແຍກເປັນຟັງຊັນບໍລິສຸດ ເພື່ອທົດສອບ (test) ໄດ້
// ໃຊ້ຮ່ວມກັນລະຫວ່າງໜ້າ POS ແລະ test ໃຫ້ເປັນສູດດຽວກັນ (single source of truth)
import { toLak, type CurrencyCode } from "@/core/currency";

export type CalcItem = { qty: number | string; unitPrice: number | string };
export type CalcPayment = { amount: number | string; currency: CurrencyCode };

/** ຍอดรวมย่อย = Σ (ຈຳນວນ × ລາຄາ/ຫົວໜ່ວຍ) */
export function computeSubtotal(items: CalcItem[]): number {
  return items.reduce(
    (sum, l) => sum + Number(l.qty || 0) * Number(l.unitPrice || 0),
    0
  );
}

/** ຍອດສຸດທິ = ຍอดรวมย่อย − ສ່ວນຫຼຸດ (ບໍ່ຕໍ່າກວ່າ 0) */
export function computeTotal(subtotal: number, discount: number | string): number {
  return Math.max(subtotal - Number(discount || 0), 0);
}

/** ຍอดรับจริงรวม (ແປງທຸກສະກຸນເປັນ LAK ຕາມເຣດ) */
export function computeReceivedLak(
  payments: CalcPayment[],
  rates: { THB: number; USD: number }
): number {
  return payments.reduce(
    (sum, p) =>
      sum + toLak(Number(p.amount || 0), p.currency === "LAK" ? 1 : rates[p.currency]),
    0
  );
}

/** ເງິນທอน = ຮັບ − ຕ້องจ่าย (ບໍ່ຕໍ່າກວ່າ 0) */
export function computeChange(receivedLak: number, total: number): number {
  return Math.max(receivedLak - total, 0);
}

/** ຍอดค้าง (ຕິດໜີ້) = ຕ้องจ่าย − ຮັບ (ບໍ່ຕໍ່າກວ່າ 0) */
export function computeShortfall(receivedLak: number, total: number): number {
  return Math.max(total - receivedLak, 0);
}
