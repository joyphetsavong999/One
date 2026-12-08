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

type AppKeyLite = "retail" | "wholesale" | "purchasing" | "warehouse" | "delivery" | "hr";

/** ຕົວເລກ "ວຽກທີ່ຕ້ອງເຮັດ" ໃນກ່ອງແອັບຂອງ launcher — ຄິດສະເພາະແອັບທີ່ຜູ້ໃຊ້ເຫັນ */
export async function getAppCounts(visible: string[]): Promise<Partial<Record<AppKeyLite, number>>> {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const want = (k: AppKeyLite) => visible.includes(k);
  const jobs: [AppKeyLite, Promise<number>][] = [];
  if (want("retail")) jobs.push(["retail", prisma.sale.count({ where: { status: "COMPLETED", channel: "RETAIL", createdAt: { gte: todayStart } } })]);
  if (want("wholesale")) jobs.push(["wholesale", prisma.salesOrder.count({ where: { status: { in: ["OPEN", "PARTIAL"] } } })]);
  if (want("purchasing")) jobs.push(["purchasing", prisma.purchase.count({ where: { status: "PENDING_APPROVAL" } })]);
  if (want("warehouse"))
    jobs.push(["warehouse", prisma.product.count({ where: { isActive: true, minStock: { gt: 0 }, stockQty: { lt: prisma.product.fields.minStock } } })]);
  if (want("delivery"))
    jobs.push([
      "delivery",
      prisma.sale.count({
        where: { status: "COMPLETED", deliveryStatus: "PENDING", deliveryStops: { none: { status: "PENDING", trip: { status: { in: ["PLANNED", "IN_PROGRESS"] } } } } },
      }),
    ]);
  if (want("hr")) jobs.push(["hr", prisma.leaveRequest.count({ where: { status: "PENDING" } })]);
  const values = await Promise.all(jobs.map(([, p]) => p));
  return Object.fromEntries(jobs.map(([k], i) => [k, values[i]]));
}

/** ພາບລວມທຸກແອັບ (ໜ້າຜູ້ບໍລິຫານ). ຕົວເລກເງິນ/ກຳໄລ ຄິດສະເພາະເມື່ອ withMoney */
export async function getOverview(withMoney: boolean) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [pendingPo, pendingDelivery, activeTrips, pendingLeave, stopsThisMonth] = await Promise.all([
    prisma.purchase.count({ where: { status: "PENDING_APPROVAL" } }),
    prisma.sale.count({ where: { status: "COMPLETED", deliveryStatus: "PENDING" } }),
    prisma.deliveryTrip.count({ where: { status: { in: ["PLANNED", "IN_PROGRESS"] } } }),
    prisma.leaveRequest.count({ where: { status: "PENDING" } }),
    prisma.deliveryStop.findMany({
      where: { status: "DELIVERED", doneAt: { gte: monthStart }, sale: { deliveryDate: { not: null } } },
      select: { doneAt: true, sale: { select: { deliveryDate: true } } },
    }),
  ]);
  // ສົ່ງທັນ = ສົ່ງພາຍໃນມື້ນັດ (ກ່ອນສິ້ນມື້ຂອງວັນນັດ)
  const onTime = stopsThisMonth.filter((s) => {
    const due = new Date(s.sale.deliveryDate!);
    due.setHours(23, 59, 59, 999);
    return s.doneAt! <= due;
  }).length;
  const onTimePct = stopsThisMonth.length > 0 ? Math.round((onTime / stopsThisMonth.length) * 100) : null;

  let money: { cash: number; ap: number; inventory: number; monthProfit: number; lastPayroll: number | null } | null = null;
  if (withMoney) {
    const [cashSum, apSum, products, plLines, lastRun] = await Promise.all([
      prisma.journalLine.aggregate({ where: { account: { code: { in: ["1101", "1102"] } } }, _sum: { debit: true, credit: true } }),
      prisma.journalLine.aggregate({ where: { account: { code: "2101" } }, _sum: { debit: true, credit: true } }),
      prisma.product.findMany({ where: { isActive: true }, select: { stockQty: true, costPrice: true } }),
      prisma.journalLine.findMany({
        where: { entry: { date: { gte: monthStart } }, account: { type: { in: ["REVENUE", "EXPENSE"] } } },
        select: { debit: true, credit: true },
      }),
      prisma.payrollRun.findFirst({ where: { status: { in: ["APPROVED", "PAID"] } }, orderBy: [{ year: "desc" }, { month: "desc" }], include: { payslips: { select: { net: true } } } }),
    ]);
    money = {
      cash: Number(cashSum._sum.debit ?? 0) - Number(cashSum._sum.credit ?? 0),
      ap: Number(apSum._sum.credit ?? 0) - Number(apSum._sum.debit ?? 0),
      inventory: products.reduce((s, p) => s + Math.max(Number(p.stockQty), 0) * Number(p.costPrice), 0),
      // ລາຍຮັບ (Cr) − ຄ່າໃຊ້ຈ່າຍ (Dr) = Σ(credit − debit)
      monthProfit: plLines.reduce((s, l) => s + Number(l.credit) - Number(l.debit), 0),
      lastPayroll: lastRun ? lastRun.payslips.reduce((s, p) => s + Number(p.net), 0) : null,
    };
  }
  return { pendingPo, pendingDelivery, activeTrips, pendingLeave, onTimePct, money };
}
