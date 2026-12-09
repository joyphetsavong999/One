import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { summarizeShift, type ShiftSummary } from "@/modules/retail/lib/shift";

// Public API ຝັ່ງ server ຂອງ module retail

type Db = Prisma.TransactionClient | typeof prisma;

/** ກະທີ່ເປີດຢູ່ຂອງຜູ້ໃຊ້ (ຂາຍໃນ POS ໄດ້ສະເພາະເມື່ອມີກະເປີດ) */
export function getOpenShift(db: Db, userId: string) {
  return db.cashShift.findFirst({ where: { userId, status: "OPEN" }, orderBy: { openedAt: "desc" } });
}

/** ສະຫຼຸບເງິນຂອງກະ ຈາກການຊຳລະທີ່ຜູ້ໃຊ້ຄົນນັ້ນບັນທຶກ ລະຫວ່າງເປີດ–ປິດກະ (ລວມຮັບຊຳລະໜີ້ ແລະເງິນຄືນ) */
export async function computeShiftSummary(
  db: Db,
  shift: { userId: string; openedAt: Date; closedAt: Date | null; openingCash: Prisma.Decimal }
): Promise<ShiftSummary> {
  const payments = await db.payment.findMany({
    where: {
      userId: shift.userId,
      paidAt: { gte: shift.openedAt, ...(shift.closedAt ? { lte: shift.closedAt } : {}) },
    },
    select: { method: true, currency: true, amount: true, amountForeign: true },
  });
  return summarizeShift(
    Number(shift.openingCash),
    payments.map((p) => ({
      method: p.method,
      currency: p.currency,
      amount: Number(p.amount),
      amountForeign: p.amountForeign === null ? null : Number(p.amountForeign),
    }))
  );
}
