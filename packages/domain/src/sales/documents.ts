import type { Db } from "../db";

// ຂໍ້ມູນເອກະສານພິມ (ບິນຂາຍ / ໃບສະເໜີລາຄາ) — ຜູ້ທີ່ login ແລ້ວທຸກຄົນເບິ່ງໄດ້ (ຄືເດີມ)

export function saleDocument(db: Db, id: string) {
  return db.sale.findUnique({
    where: { id },
    include: {
      customer: { select: { name: true, phone: true, address: true } },
      user: { select: { name: true } },
      items: {
        include: {
          product: { select: { name: true, size: true, weightPerUnit: true } },
        },
      },
      // ການຈ່າຍເງິນ — ພິມສ່ວນ "ຊຳລະດ້ວຍ / ຮັບມາ / ທອນ"
      payments: {
        select: { method: true, currency: true, amount: true, amountForeign: true, exchangeRate: true, tendered: true, paidAt: true },
        orderBy: { paidAt: "asc" },
      },
    },
  });
}

export function quoteDocument(db: Db, id: string) {
  return db.quotation.findUnique({
    where: { id },
    include: {
      customer: { select: { name: true, phone: true, address: true } },
      user: { select: { name: true } },
      items: {
        include: {
          product: {
            select: {
              name: true,
              size: true,
              weightPerUnit: true,
              baseUnitId: true,
              units: { select: { unitId: true, factor: true } },
            },
          },
        },
      },
    },
  });
}

export type SaleDocumentData = NonNullable<Awaited<ReturnType<typeof saleDocument>>>;
export type QuoteDocumentData = NonNullable<Awaited<ReturnType<typeof quoteDocument>>>;
