import { Prisma } from "../generated/prisma/client";
import type { Tx } from "../db";
import { postJournal } from "../accounting/posting";
import { paymentLines } from "../accounting/journal";

// ບັນທຶກການຊຳລະຂອງບິນ 1 ໃບ (ໃຊ້ຮ່ວມ ບິນດຽວ / ຊຳລະລວມ). ສູດຕັດໜີ້ຢູ່ allocate.ts

export type ApplyPaymentInput = {
  sale: { id: string; code: string; total: Prisma.Decimal | number; paidAmount: Prisma.Decimal | number };
  userId: string;
  method: "CASH" | "TRANSFER" | "OTHER";
  currency: "LAK" | "THB" | "USD";
  /** ເງິນກີບທີ່ຕັດບິນນີ້ (ບໍ່ເກີນຍອດຄ້າງ) */
  amountLak: number;
  /** ຍອດຕາມສະກຸນທີ່ຮັບ (ສະກຸນຕ່າງປະເທດເທົ່ານັ້ນ) */
  amountForeign: number | null;
  exchangeRate: number | null;
  note?: string | null;
};

/**
 * ບັນທຶກການຊຳລະຂອງບິນ 1 ໃບ: Payment + paidAmount/paymentStatus + ລົງບັນຊີ (Dr ເງິນ / Cr ລູກໜີ້).
 * ຜູ້ເອີ້ນກວດສະຖານະບິນ ແລະຍອດຄ້າງເອງ (ພາຍໃນ transaction ທີ່ລັອກບິນແລ້ວ)
 */
export async function applySalePayment(tx: Tx, p: ApplyPaymentInput): Promise<{ newPaid: number; status: "PAID" | "PARTIAL" }> {
  const total = Number(p.sale.total);
  const newPaid = Number(p.sale.paidAmount) + p.amountLak;
  const status = newPaid >= total - 0.005 ? "PAID" : "PARTIAL";
  await tx.payment.create({
    data: {
      saleId: p.sale.id,
      userId: p.userId,
      method: p.method,
      currency: p.currency,
      amount: new Prisma.Decimal(p.amountLak.toFixed(2)),
      amountForeign: p.currency !== "LAK" && p.amountForeign !== null ? new Prisma.Decimal(p.amountForeign.toFixed(2)) : null,
      exchangeRate: p.exchangeRate !== null ? new Prisma.Decimal(p.exchangeRate.toFixed(4)) : null,
      note: p.note || null,
    },
  });
  await tx.sale.update({
    where: { id: p.sale.id },
    data: { paidAmount: new Prisma.Decimal(newPaid.toFixed(2)), paymentStatus: status },
  });
  await postJournal(tx, {
    refType: "sale",
    refId: p.sale.id,
    memo: `ຮັບຊຳລະໜີ້ ${p.sale.code}`,
    userId: p.userId,
    lines: paymentLines(p.method, Number(p.amountLak.toFixed(2))),
  });
  return { newPaid, status };
}
