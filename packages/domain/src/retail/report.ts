import type { Db } from "../db";
import { computeShiftSummary } from "./shift";
import { shiftDifference } from "./summary";

// ລາຍງານປະຈຳວັນຂອງແອັບຂາຍໜ້າຮ້ານ (channel RETAIL): ສະຫຼຸບບິນ, ເງິນທີ່ຮັບ, ສິນຄ້າຂາຍດີ, ພະນັກງານ, ກະ
// ຂອບເຂດ "ມື້" = ເວລາຂອງເຄື່ອງ server (ຄືກັບ exec dashboard)

const r2 = (n: number) => Math.round(n * 100) / 100;

/** "YYYY-MM-DD" → [ເລີ່ມມື້, ເລີ່ມມື້ຖັດໄປ) ຕາມເວລາ server. ຜິດຮູບແບບ / ວັນທີບໍ່ມີຈິງ / ອະນາຄົດ → null */
export function parseReportDay(value: string | undefined, now = new Date()): { from: Date; to: Date } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const from = new Date(y, mo, d);
  if (from.getFullYear() !== y || from.getMonth() !== mo || from.getDate() !== d) return null;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (from > todayStart) return null;
  return { from, to: new Date(y, mo, d + 1) };
}

// ── ຂໍ້ມູນດິບ (input ຂອງ summarizeDay) ──

export type DaySale = {
  status: "COMPLETED" | "CANCELLED";
  userId: string;
  userName: string;
  subtotal: number;
  discount: number;
  total: number; // ຍອດປັດຈຸບັນ (ຫຼັງຮັບຄືນ)
  paidAmount: number;
  items: { productId: string; qty: number; qtyBase: number; returnedQty: number; unitPrice: number; costBase: number }[];
};

export type DayPayment = {
  method: "CASH" | "TRANSFER" | "OTHER";
  currency: "LAK" | "THB" | "USD";
  amount: number; // LAK (ຄືນເງິນ = ຕິດລົບ)
  amountForeign: number | null;
  /** ບິນຂອງການຊຳລະນີ້ຂາຍໃນມື້ທີ່ລາຍງານບໍ່ */
  saleInDay: boolean;
};

export type MoneyBucket = {
  totalLak: number;
  cashLak: number;
  transferLak: number; // ໂອນ + ອື່ນໆ
  /** ເງິນສົດຕາມສະກຸນທີ່ຮັບຈິງ */
  cashByCurrency: Record<"LAK" | "THB" | "USD", number>;
};

const emptyBucket = (): MoneyBucket => ({ totalLak: 0, cashLak: 0, transferLak: 0, cashByCurrency: { LAK: 0, THB: 0, USD: 0 } });

function addTo(b: MoneyBucket, p: DayPayment) {
  b.totalLak += p.amount;
  if (p.method === "CASH") {
    b.cashLak += p.amount;
    const sign = p.amount < 0 ? -1 : 1;
    b.cashByCurrency[p.currency] += p.currency === "LAK" ? p.amount : sign * Math.abs(p.amountForeign ?? 0);
  } else {
    b.transferLak += p.amount;
  }
}

function roundBucket(b: MoneyBucket): MoneyBucket {
  return {
    totalLak: r2(b.totalLak),
    cashLak: r2(b.cashLak),
    transferLak: r2(b.transferLak),
    cashByCurrency: { LAK: r2(b.cashByCurrency.LAK), THB: r2(b.cashByCurrency.THB), USD: r2(b.cashByCurrency.USD) },
  };
}

export type DaySummary = {
  totals: {
    bills: number;
    subtotal: number;
    discount: number;
    total: number;
    avgPerBill: number;
    /** ສ່ວນທີ່ຍັງບໍ່ໄດ້ຮັບ ຂອງບິນທີ່ຂາຍມື້ນີ້ */
    credit: number;
    cancelledBills: number;
    cancelledTotal: number;
    cost?: number;
    profit?: number;
  };
  /** ເງິນທີ່ຮັບໃນມື້: ຂາຍມື້ນີ້ / ເກັບໜີ້ບິນເກົ່າ / ຄືນເງິນ (ຕິດລົບ) / ລວມ */
  money: { sale: MoneyBucket; debt: MoneyBucket; refund: MoneyBucket; net: MoneyBucket };
  topProducts: { productId: string; qtyBase: number; revenue: number; cost?: number; profit?: number }[];
  byStaff: { userId: string; name: string; bills: number; total: number; profit?: number }[];
};

/** ຄິດລາຍງານຈາກຂໍ້ມູນດິບ (pure). withProfit = false → ບໍ່ມີ field ຕົ້ນທຶນ / ກຳໄລ ເລີຍ */
export function summarizeDay(sales: DaySale[], payments: DayPayment[], withProfit: boolean, topN = 20): DaySummary {
  const done = sales.filter((s) => s.status === "COMPLETED");
  const cancelled = sales.filter((s) => s.status === "CANCELLED");

  const products = new Map<string, { qtyBase: number; revenue: number; cost: number }>();
  const staff = new Map<string, { name: string; bills: number; total: number; cost: number }>();
  let cost = 0;
  for (const s of done) {
    let saleCost = 0;
    for (const it of s.items) {
      // ສະເພາະສ່ວນທີ່ບໍ່ໄດ້ຮັບຄືນ
      const keep = it.qty > 0 ? (it.qty - it.returnedQty) / it.qty : 0;
      if (keep <= 0) continue;
      const qtyBase = it.qtyBase * keep;
      const itemCost = it.costBase * qtyBase;
      saleCost += itemCost;
      const p = products.get(it.productId) ?? { qtyBase: 0, revenue: 0, cost: 0 };
      p.qtyBase += qtyBase;
      p.revenue += it.unitPrice * (it.qty - it.returnedQty);
      p.cost += itemCost;
      products.set(it.productId, p);
    }
    cost += saleCost;
    const st = staff.get(s.userId) ?? { name: s.userName, bills: 0, total: 0, cost: 0 };
    st.bills += 1;
    st.total += s.total;
    st.cost += saleCost;
    staff.set(s.userId, st);
  }

  const total = done.reduce((a, s) => a + s.total, 0);
  const money = { sale: emptyBucket(), debt: emptyBucket(), refund: emptyBucket(), net: emptyBucket() };
  for (const p of payments) {
    addTo(p.amount < 0 ? money.refund : p.saleInDay ? money.sale : money.debt, p);
    addTo(money.net, p);
  }

  return {
    totals: {
      bills: done.length,
      subtotal: r2(done.reduce((a, s) => a + s.subtotal, 0)),
      discount: r2(done.reduce((a, s) => a + s.discount, 0)),
      total: r2(total),
      avgPerBill: done.length ? r2(total / done.length) : 0,
      credit: r2(done.reduce((a, s) => a + Math.max(s.total - s.paidAmount, 0), 0)),
      cancelledBills: cancelled.length,
      cancelledTotal: r2(cancelled.reduce((a, s) => a + s.total, 0)),
      ...(withProfit ? { cost: r2(cost), profit: r2(total - cost) } : {}),
    },
    money: {
      sale: roundBucket(money.sale),
      debt: roundBucket(money.debt),
      refund: roundBucket(money.refund),
      net: roundBucket(money.net),
    },
    topProducts: [...products.entries()]
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .slice(0, topN)
      .map(([productId, p]) => ({
        productId,
        qtyBase: Math.round(p.qtyBase * 10000) / 10000,
        revenue: r2(p.revenue),
        ...(withProfit ? { cost: r2(p.cost), profit: r2(p.revenue - p.cost) } : {}),
      })),
    byStaff: [...staff.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .map(([userId, s]) => ({
        userId,
        name: s.name,
        bills: s.bills,
        total: r2(s.total),
        ...(withProfit ? { profit: r2(s.total - s.cost) } : {}),
      })),
  };
}

// ── query ──

export type DailyReportQuery = {
  from: Date;
  to: Date;
  /** null = ທຸກຄົນ (ຜູ້ຈັດການ) */
  userId: string | null;
  withProfit: boolean;
  /** ສົ່ງລາຍຊື່ພະນັກງານໃຫ້ເລືອກ + ຍອດຕາມພະນັກງານ (ຜູ້ຈັດການເທົ່ານັ້ນ) */
  seeAll: boolean;
};

export async function getDailyReport(db: Db, q: DailyReportQuery) {
  const inDay = { gte: q.from, lt: q.to };
  const byUser = q.userId ? { userId: q.userId } : {};

  const [sales, payments, shifts, returns] = await Promise.all([
    db.sale.findMany({
      where: { channel: "RETAIL", createdAt: inDay, ...byUser },
      select: {
        status: true,
        userId: true,
        subtotal: true,
        discount: true,
        total: true,
        paidAmount: true,
        user: { select: { name: true } },
        items: { select: { productId: true, qty: true, qtyBase: true, returnedQty: true, unitPrice: true, costBase: true } },
      },
    }),
    // ເງິນທີ່ພະນັກງານຮັບ / ຄືນ ໃນມື້ (ສະເພາະບິນໜ້າຮ້ານ)
    db.payment.findMany({
      where: { paidAt: inDay, sale: { channel: "RETAIL" }, ...byUser },
      select: {
        method: true,
        currency: true,
        amount: true,
        amountForeign: true,
        sale: { select: { createdAt: true } },
      },
    }),
    db.cashShift.findMany({
      where: { openedAt: inDay, ...byUser },
      include: { user: { select: { name: true } } },
      orderBy: { openedAt: "asc" },
    }),
    // ໃບຮັບຄືນຂອງມື້ (ຜູ້ຮັບຄືນ = userId) ສະເພາະບິນໜ້າຮ້ານ
    db.saleReturn.findMany({
      where: { createdAt: inDay, sale: { channel: "RETAIL" }, ...byUser },
      select: { returnAmount: true, refundLak: true, items: { select: { total: true, restock: true } } },
    }),
  ]);

  const summary = summarizeDay(
    sales.map((s) => ({
      status: s.status,
      userId: s.userId,
      userName: s.user.name,
      subtotal: Number(s.subtotal),
      discount: Number(s.discount),
      total: Number(s.total),
      paidAmount: Number(s.paidAmount),
      items: s.items.map((i) => ({
        productId: i.productId,
        qty: Number(i.qty),
        qtyBase: Number(i.qtyBase),
        returnedQty: Number(i.returnedQty),
        unitPrice: Number(i.unitPrice),
        costBase: Number(i.costBase),
      })),
    })),
    payments.map((p) => ({
      method: p.method,
      currency: p.currency,
      amount: Number(p.amount),
      amountForeign: p.amountForeign === null ? null : Number(p.amountForeign),
      saleInDay: p.sale.createdAt >= q.from && p.sale.createdAt < q.to,
    })),
    q.withProfit
  );

  // ຊື່ສິນຄ້າ + ຫົວໜ່ວຍຖານ ຂອງສິນຄ້າຂາຍດີ
  const names = await db.product.findMany({
    where: { id: { in: summary.topProducts.map((p) => p.productId) } },
    select: { id: true, name: true, baseUnit: { select: { name: true } } },
  });
  const nameOf = new Map(names.map((n) => [n.id, n]));

  // ກະຂອງມື້: ກະທີ່ຍັງເປີດ → ຄິດຍອດທີ່ຄວນມີສົດ
  const shiftRows = await Promise.all(
    shifts.map(async (s) => {
      const expected =
        s.status === "CLOSED" && s.expectedCash !== null
          ? Number(s.expectedCash)
          : (await computeShiftSummary(db, s)).expectedCash;
      const closing = s.closingCash === null ? null : Number(s.closingCash);
      return {
        id: s.id,
        code: s.code,
        userName: s.user.name,
        status: s.status,
        openedAt: s.openedAt,
        closedAt: s.closedAt,
        openingCash: Number(s.openingCash),
        expectedCash: expected,
        closingCash: closing,
        difference: closing === null ? null : shiftDifference(expected, closing),
      };
    })
  );

  // ລາຍຊື່ພະນັກງານທີ່ມີບິນ / ກະໃນມື້ — ໃຫ້ຜູ້ຈັດການເລືອກກັ່ນຕອງ
  let staffOptions: { id: string; name: string }[] = [];
  if (q.seeAll) {
    const [su, sh] = await Promise.all([
      db.sale.findMany({ where: { channel: "RETAIL", createdAt: inDay }, select: { userId: true }, distinct: ["userId"] }),
      db.cashShift.findMany({ where: { openedAt: inDay }, select: { userId: true }, distinct: ["userId"] }),
    ]);
    const ids = [...new Set([...su, ...sh].map((x) => x.userId))];
    staffOptions = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  }

  // ຮັບຄືນ: ຈຳນວນໃບ, ມູນຄ່າສິນຄ້າ, ເງິນທີ່ຄືນ, ມູນຄ່າຂອງເສຍ (ລາຄາຂາຍ)
  const returnsSummary = {
    count: returns.length,
    amount: r2(returns.reduce((a, x) => a + Number(x.returnAmount), 0)),
    refund: r2(returns.reduce((a, x) => a + Number(x.refundLak), 0)),
    scrapAmount: r2(returns.flatMap((x) => x.items).filter((i) => !i.restock).reduce((a, i) => a + Number(i.total), 0)),
  };

  return {
    ...summary,
    returns: returnsSummary,
    topProducts: summary.topProducts.map((p) => ({
      ...p,
      name: nameOf.get(p.productId)?.name ?? "—",
      unitName: nameOf.get(p.productId)?.baseUnit.name ?? "",
    })),
    byStaff: q.seeAll ? summary.byStaff : [],
    shifts: shiftRows,
    staffOptions,
    userId: q.userId,
    withProfit: q.withProfit,
  };
}

export type DailyReport = Awaited<ReturnType<typeof getDailyReport>>;
