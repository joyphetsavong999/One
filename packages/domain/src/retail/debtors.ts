import type { Db } from "../db";
import { agingBuckets } from "../sales/allocate";

// read model ຂອງລູກໜີ້ໜ້າຮ້ານ: ບິນ channel RETAIL ທີ່ຍັງຄ້າງ (ຕິດໜີ້ຕ້ອງມີລູກຄ້າສະເໝີ)

const r2 = (n: number) => Math.round(n * 100) / 100;
const OPEN = { channel: "RETAIL" as const, status: "COMPLETED" as const, paymentStatus: { in: ["UNPAID" as const, "PARTIAL" as const] } };

/** ໜີ້ຄ້າງທຸກ channel ຕໍ່ລູກຄ້າ (ໃຊ້ຄິດວົງເງິນທີ່ເຫຼືອ — ຄືກັບການກວດຕອນຂາຍ) */
async function owedAllChannels(db: Db, customerIds: string[]) {
  const rows = await db.sale.groupBy({
    by: ["customerId"],
    where: { customerId: { in: customerIds }, status: "COMPLETED", paymentStatus: { in: ["UNPAID", "PARTIAL"] } },
    _sum: { total: true, paidAmount: true },
  });
  return new Map(rows.map((r) => [r.customerId!, r2(Number(r._sum.total ?? 0) - Number(r._sum.paidAmount ?? 0))]));
}

/** ລາຍຊື່ລູກໜີ້ໜ້າຮ້ານ + ສະຫຼຸບ — ຮຽງຈາກບິນຄ້າງເກົ່າສຸດ */
export async function listRetailDebtors(db: Db, now = new Date()) {
  const sales = await db.sale.findMany({
    where: { ...OPEN, customerId: { not: null } },
    select: { id: true, createdAt: true, total: true, paidAmount: true, customerId: true },
  });
  const ids = [...new Set(sales.map((s) => s.customerId!))];
  const [customers, owedAll] = await Promise.all([
    db.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, phone: true, creditLimit: true } }),
    owedAllChannels(db, ids),
  ]);
  const debtors = customers
    .map((c) => {
      const bills = sales
        .filter((s) => s.customerId === c.id)
        .map((s) => ({ saleId: s.id, createdAt: s.createdAt, outstanding: r2(Number(s.total) - Number(s.paidAmount)) }));
      const oldest = bills.reduce((m, b) => (b.createdAt < m ? b.createdAt : m), bills[0].createdAt);
      const creditLimit = Number(c.creditLimit);
      const owed = owedAll.get(c.id) ?? 0;
      return {
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        billCount: bills.length,
        outstanding: r2(bills.reduce((s, b) => s + b.outstanding, 0)),
        oldestAt: oldest,
        oldestDays: Math.floor((now.getTime() - oldest.getTime()) / 86_400_000),
        aging: agingBuckets(bills, now),
        creditLimit,
        owedAllChannels: owed,
        creditLeft: r2(creditLimit - owed),
      };
    })
    .sort((a, b) => a.oldestAt.getTime() - b.oldestAt.getTime());
  return {
    debtors,
    totals: {
      outstanding: r2(debtors.reduce((s, d) => s + d.outstanding, 0)),
      count: debtors.length,
      over60: r2(debtors.reduce((s, d) => s + d.aging.d61, 0)),
    },
  };
}

/** ລູກຄ້າ 1 ຄົນ: ບິນໜ້າຮ້ານທີ່ຄ້າງ (ເກົ່າສຸດກ່ອນ) + ປະຫວັດຊຳລະ 50 ລາຍການ. ບໍ່ພົບ → null */
export async function getRetailDebtor(db: Db, customerId: string) {
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, name: true, phone: true, address: true, creditLimit: true },
  });
  if (!customer) return null;
  const [bills, payments, owedAll] = await Promise.all([
    db.sale.findMany({
      where: { ...OPEN, customerId },
      select: {
        id: true,
        code: true,
        createdAt: true,
        total: true,
        paidAmount: true,
        paymentStatus: true,
        items: { select: { qty: true, unitName: true, product: { select: { name: true } } } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.payment.findMany({
      where: { sale: { customerId, channel: "RETAIL" } },
      select: {
        id: true,
        paidAt: true,
        method: true,
        currency: true,
        amount: true,
        amountForeign: true,
        note: true,
        sale: { select: { code: true } },
        user: { select: { name: true } },
      },
      orderBy: { paidAt: "desc" },
      take: 50,
    }),
    owedAllChannels(db, [customerId]),
  ]);
  const owed = owedAll.get(customerId) ?? 0;
  return {
    customer: { ...customer, creditLimit: Number(customer.creditLimit) },
    bills: bills.map((b) => ({ ...b, outstanding: r2(Number(b.total) - Number(b.paidAmount)) })),
    payments,
    owedAllChannels: owed,
    creditLeft: r2(Number(customer.creditLimit) - owed),
  };
}

export type RetailDebtors = Awaited<ReturnType<typeof listRetailDebtors>>;
export type RetailDebtor = NonNullable<Awaited<ReturnType<typeof getRetailDebtor>>>;
