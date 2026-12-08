import "server-only";
import { prisma } from "@/core/db/prisma";

export async function getDashboardData() {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [todaySales, lowStockProducts, lowStockCount, debtAgg, recentSales] =
    await Promise.all([
      prisma.sale.findMany({
        where: { status: "COMPLETED", createdAt: { gte: todayStart } },
        include: { items: true },
      }),
      prisma.product.findMany({
        where: {
          isActive: true,
          stockQty: { lt: prisma.product.fields.minStock },
        },
        select: {
          id: true,
          name: true,
          stockQty: true,
          minStock: true,
          baseUnit: { select: { name: true } },
        },
        orderBy: { stockQty: "asc" },
        take: 5,
      }),
      prisma.product.count({
        where: {
          isActive: true,
          stockQty: { lt: prisma.product.fields.minStock },
        },
      }),
      prisma.sale.aggregate({
        where: {
          status: "COMPLETED",
          paymentStatus: { in: ["UNPAID", "PARTIAL"] },
        },
        _sum: { total: true, paidAmount: true },
      }),
      prisma.sale.findMany({
        where: { status: "COMPLETED" },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

  return { todaySales, lowStockProducts, lowStockCount, debtAgg, recentSales };
}

/** ບິນ + ຄ່າໃຊ້ຈ່າຍ ໃນຊ່ວງວັນທີ (ລາຍງານ) */
export async function getReportRangeData(from: Date, toEnd: Date) {
  const [sales, expenseAgg] = await Promise.all([
    prisma.sale.findMany({
      where: {
        status: "COMPLETED",
        createdAt: { gte: from, lt: toEnd },
      },
      include: {
        items: true,
        user: { select: { name: true } },
        customer: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.expense.aggregate({
      where: { date: { gte: from, lt: toEnd } },
      _sum: { amount: true },
    }),
  ]);
  return { sales, expenseAgg };
}

/** ຊື່ສິນຄ້າ + ຫົວໜ່ວຍຖານ ສຳລັບລາຍງານສິນຄ້າຂາຍດີ */
export function getProductNames(productIds: string[]) {
  return prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, baseUnit: { select: { name: true } } },
  });
}
