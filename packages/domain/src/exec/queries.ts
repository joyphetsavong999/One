import type { PrismaClient } from "../generated/prisma/client";

// read model ຂອງແອັບຜູ້ບໍລິຫານ + ຕົວເລກໃນ launcher — api ເອີ້ນ, web ໃຊ້ type

export async function getDashboardData(db: PrismaClient) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [todaySales, lowStockProducts, lowStockCount, debtAgg, recentSales] =
    await Promise.all([
      db.sale.findMany({
        where: { status: "COMPLETED", createdAt: { gte: todayStart } },
        include: { items: true },
      }),
      db.product.findMany({
        where: {
          isActive: true,
          stockQty: { lt: db.product.fields.minStock },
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
      db.product.count({
        where: {
          isActive: true,
          stockQty: { lt: db.product.fields.minStock },
        },
      }),
      db.sale.aggregate({
        where: {
          status: "COMPLETED",
          paymentStatus: { in: ["UNPAID", "PARTIAL"] },
        },
        _sum: { total: true, paidAmount: true },
      }),
      db.sale.findMany({
        where: { status: "COMPLETED" },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

  return { todaySales, lowStockProducts, lowStockCount, debtAgg, recentSales };
}

/** ບິນ + ຄ່າໃຊ້ຈ່າຍ ໃນຊ່ວງວັນທີ (ລາຍງານ) */
export async function getReportRangeData(db: PrismaClient, from: Date, toEnd: Date) {
  const [sales, expenseAgg] = await Promise.all([
    db.sale.findMany({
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
    db.expense.aggregate({
      where: { date: { gte: from, lt: toEnd } },
      _sum: { amount: true },
    }),
  ]);
  return { sales, expenseAgg };
}

/** ຊື່ສິນຄ້າ + ຫົວໜ່ວຍຖານ ສຳລັບລາຍງານສິນຄ້າຂາຍດີ */
export function getProductNames(db: PrismaClient, productIds: string[]) {
  return db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, baseUnit: { select: { name: true } } },
  });
}

type AppKeyLite = "retail" | "wholesale" | "purchasing" | "warehouse" | "delivery" | "hr";

/** ຕົວເລກ "ວຽກທີ່ຕ້ອງເຮັດ" ໃນກ່ອງແອັບຂອງ launcher — ຄິດສະເພາະແອັບທີ່ຜູ້ໃຊ້ເຫັນ */
export async function getAppCounts(db: PrismaClient, visible: string[]): Promise<Partial<Record<AppKeyLite, number>>> {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const want = (k: AppKeyLite) => visible.includes(k);
  const jobs: [AppKeyLite, Promise<number>][] = [];
  if (want("retail")) jobs.push(["retail", db.sale.count({ where: { status: "COMPLETED", channel: "RETAIL", createdAt: { gte: todayStart } } })]);
  if (want("wholesale")) jobs.push(["wholesale", db.salesOrder.count({ where: { status: { in: ["OPEN", "PARTIAL"] } } })]);
  if (want("purchasing")) jobs.push(["purchasing", db.purchase.count({ where: { status: "PENDING_APPROVAL" } })]);
  if (want("warehouse"))
    jobs.push(["warehouse", db.product.count({ where: { isActive: true, minStock: { gt: 0 }, stockQty: { lt: db.product.fields.minStock } } })]);
  if (want("delivery"))
    jobs.push([
      "delivery",
      db.sale.count({
        where: { status: "COMPLETED", deliveryStatus: "PENDING", deliveryStops: { none: { status: "PENDING", trip: { status: { in: ["PLANNED", "IN_PROGRESS"] } } } } },
      }),
    ]);
  if (want("hr")) jobs.push(["hr", db.leaveRequest.count({ where: { status: "PENDING" } })]);
  const values = await Promise.all(jobs.map(([, p]) => p));
  return Object.fromEntries(jobs.map(([k], i) => [k, values[i]]));
}

/** ພາບລວມທຸກແອັບ (ໜ້າຜູ້ບໍລິຫານ). ຕົວເລກເງິນ/ກຳໄລ ຄິດສະເພາະເມື່ອ withMoney */
export async function getOverview(db: PrismaClient, withMoney: boolean) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [pendingPo, pendingDelivery, activeTrips, pendingLeave, stopsThisMonth] = await Promise.all([
    db.purchase.count({ where: { status: "PENDING_APPROVAL" } }),
    db.sale.count({ where: { status: "COMPLETED", deliveryStatus: "PENDING" } }),
    db.deliveryTrip.count({ where: { status: { in: ["PLANNED", "IN_PROGRESS"] } } }),
    db.leaveRequest.count({ where: { status: "PENDING" } }),
    db.deliveryStop.findMany({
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
      db.journalLine.aggregate({ where: { account: { code: { in: ["1101", "1102"] } } }, _sum: { debit: true, credit: true } }),
      db.journalLine.aggregate({ where: { account: { code: "2101" } }, _sum: { debit: true, credit: true } }),
      db.product.findMany({ where: { isActive: true }, select: { stockQty: true, costPrice: true } }),
      db.journalLine.findMany({
        where: { entry: { date: { gte: monthStart } }, account: { type: { in: ["REVENUE", "EXPENSE"] } } },
        select: { debit: true, credit: true },
      }),
      db.payrollRun.findFirst({ where: { status: { in: ["APPROVED", "PAID"] } }, orderBy: [{ year: "desc" }, { month: "desc" }], include: { payslips: { select: { net: true } } } }),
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

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
export type ReportRangeData = Awaited<ReturnType<typeof getReportRangeData>>;
export type ProductNameRows = Awaited<ReturnType<typeof getProductNames>>;
export type Overview = Awaited<ReturnType<typeof getOverview>>;
export type AppCounts = Awaited<ReturnType<typeof getAppCounts>>;
