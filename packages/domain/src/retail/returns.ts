import type { Db } from "../db";

// read model ຂອງໜ້າຮັບຄືນສິນຄ້າ

/** ໃບຮັບຄືນໃນຊ່ວງ [from, to) — ໃໝ່ສຸດກ່ອນ */
export function listReturns(db: Db, range: { from: Date; to: Date }) {
  return db.saleReturn.findMany({
    where: { createdAt: { gte: range.from, lt: range.to } },
    select: {
      id: true,
      code: true,
      createdAt: true,
      reason: true,
      note: true,
      returnAmount: true,
      refundLak: true,
      refundMethod: true,
      sale: { select: { id: true, code: true } },
      user: { select: { name: true } },
      items: {
        select: {
          id: true,
          qty: true,
          unitPrice: true,
          total: true,
          restock: true,
          saleItem: { select: { unitName: true } },
          product: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
}

/** ບິນສຳລັບຮັບຄືນ (ຈາກລະຫັດບິນ ຫຼື id): ລາຍການ + ຈຳນວນທີ່ຍັງຄືນໄດ້. ບໍ່ສົ່ງຕົ້ນທຶນ. ບໍ່ພົບ → null */
export async function lookupSaleForReturn(db: Db, by: { code?: string; id?: string }) {
  const where = by.id ? { id: by.id } : by.code ? { code: by.code.trim().toUpperCase() } : null;
  if (!where) return null;
  const sale = await db.sale.findUnique({
    where,
    select: {
      id: true,
      code: true,
      status: true,
      channel: true,
      createdAt: true,
      customerName: true,
      customer: { select: { name: true } },
      subtotal: true,
      discount: true,
      total: true,
      paidAmount: true,
      paymentStatus: true,
      items: {
        select: {
          id: true,
          productId: true,
          unitName: true,
          qty: true,
          returnedQty: true,
          unitPrice: true,
          product: { select: { name: true } },
        },
      },
    },
  });
  if (!sale) return null;
  const { customer, ...rest } = sale;
  return { ...rest, customerName: customer?.name ?? sale.customerName };
}

export type ReturnRows = Awaited<ReturnType<typeof listReturns>>;
export type SaleForReturn = NonNullable<Awaited<ReturnType<typeof lookupSaleForReturn>>>;
