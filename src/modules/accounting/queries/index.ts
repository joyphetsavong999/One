import "server-only";
import { prisma } from "@/core/db/prisma";
import type { AccountInfo, Sums } from "@/modules/accounting/lib/statements";

export function listExpenses() {
  return prisma.expense.findMany({
    include: { user: { select: { name: true } } },
    orderBy: { date: "desc" },
    take: 300,
  });
}

/** ບັນຊີຄ່າໃຊ້ຈ່າຍທີ່ເລືອກໄດ້ໃນໜ້າຄ່າໃຊ້ຈ່າຍ (ບໍ່ລວມບັນຊີຫົວ ແລະບັນຊີທີ່ລະບົບລົງເອງ) */
export function listExpenseAccounts() {
  return prisma.account.findMany({
    where: { type: "EXPENSE", isActive: true, parentId: { not: null }, code: { notIn: ["5101", "5201", "5202"] } },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}


export function listAccounts() {
  return prisma.account.findMany({ orderBy: { code: "asc" } });
}

/** ຍອດ Dr/Cr ລວມຕໍ່ບັນຊີ ໃນຊ່ວງວັນທີ (from ບໍ່ລະບຸ = ຕັ້ງແຕ່ຕົ້ນ) */
export async function accountSums(to: Date, from?: Date): Promise<{ accounts: AccountInfo[]; sums: Sums }> {
  const [accounts, grouped] = await Promise.all([
    prisma.account.findMany({ select: { id: true, code: true, name: true, type: true } }),
    prisma.journalLine.groupBy({
      by: ["accountId"],
      where: { entry: { date: { ...(from ? { gte: from } : {}), lt: to } } },
      _sum: { debit: true, credit: true },
    }),
  ]);
  return {
    accounts,
    sums: new Map(grouped.map((g) => [g.accountId, { debit: Number(g._sum.debit ?? 0), credit: Number(g._sum.credit ?? 0) }])),
  };
}

/** ບັນທຶກປະຈຳວັນລ່າສຸດ (+ ແຖວ) */
export function listJournal(take = 200) {
  return prisma.journalEntry.findMany({
    include: {
      user: { select: { name: true } },
      lines: { include: { account: { select: { code: true, name: true } } } },
      reversedBy: { select: { code: true } },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take,
  });
}

/** ບັນຊີແຍກປະເພດ (ເງິນສົດ / ທະນາຄານ…): ຍອດຍົກມາກ່ອນ from + ລາຍການ + ຍອດສະສົມ */
export async function accountLedger(code: string, from: Date, to: Date) {
  const account = await prisma.account.findUnique({ where: { code } });
  if (!account) return null;
  const [before, lines] = await Promise.all([
    prisma.journalLine.aggregate({
      where: { accountId: account.id, entry: { date: { lt: from } } },
      _sum: { debit: true, credit: true },
    }),
    prisma.journalLine.findMany({
      where: { accountId: account.id, entry: { date: { gte: from, lt: to } } },
      include: { entry: { select: { code: true, date: true, memo: true } } },
      orderBy: [{ entry: { date: "asc" } }, { entry: { createdAt: "asc" } }],
    }),
  ]);
  let running = Number(before._sum.debit ?? 0) - Number(before._sum.credit ?? 0);
  const opening = running;
  const rows = lines.map((l) => {
    running += Number(l.debit) - Number(l.credit);
    return {
      id: l.id,
      code: l.entry.code,
      date: l.entry.date,
      memo: l.entry.memo,
      debit: Number(l.debit),
      credit: Number(l.credit),
      balance: Math.round(running * 100) / 100,
    };
  });
  return { account, opening, rows, closing: Math.round(running * 100) / 100 };
}

/**
 * ເຈົ້າໜີ້ຕໍ່ຜູ້ສະໜອງ = ມູນຄ່າທີ່ຮັບເຄື່ອງແລ້ວ (ຫຼັງເລີ່ມໃຊ້ບັນຊີ) − ທີ່ຈ່າຍແລ້ວ.
 * ມູນຄ່າຮັບ ນັບຈາກລາຍການບັນຊີ "ຮັບເຄື່ອງ" (refType purchase) ເພື່ອໃຫ້ກົງກັບບັນຊີເຈົ້າໜີ້
 */
export async function getPayables() {
  const [receipts, payments, suppliers] = await Promise.all([
    prisma.journalEntry.findMany({
      where: { refType: "purchase" },
      select: { refId: true, lines: { where: { account: { code: "2101" } }, select: { debit: true, credit: true } } },
    }),
    prisma.supplierPayment.groupBy({ by: ["supplierId"], _sum: { amount: true } }),
    prisma.supplier.findMany({ select: { id: true, name: true } }),
  ]);
  const purchaseIds = [...new Set(receipts.map((r) => r.refId!).filter(Boolean))];
  const purchases = await prisma.purchase.findMany({ where: { id: { in: purchaseIds } }, select: { id: true, supplierId: true } });
  const supplierOf = new Map(purchases.map((p) => [p.id, p.supplierId]));
  const owed = new Map<string, number>();
  for (const r of receipts) {
    const sid = r.refId ? supplierOf.get(r.refId) : undefined;
    if (!sid) continue;
    const amt = r.lines.reduce((s, l) => s + Number(l.credit) - Number(l.debit), 0);
    owed.set(sid, (owed.get(sid) ?? 0) + amt);
  }
  const paid = new Map(payments.map((p) => [p.supplierId, Number(p._sum.amount ?? 0)]));
  return suppliers
    .map((s) => {
      const received = Math.round((owed.get(s.id) ?? 0) * 100) / 100;
      const paidAmt = Math.round((paid.get(s.id) ?? 0) * 100) / 100;
      return { id: s.id, name: s.name, received, paid: paidAmt, balance: Math.round((received - paidAmt) * 100) / 100 };
    })
    .filter((r) => r.received !== 0 || r.paid !== 0)
    .sort((a, b) => b.balance - a.balance);
}

export function listSupplierPayments() {
  return prisma.supplierPayment.findMany({
    include: { supplier: { select: { name: true } }, user: { select: { name: true } } },
    orderBy: { paidAt: "desc" },
    take: 100,
  });
}

export function listPeriods() {
  return prisma.fiscalPeriod.findMany({ orderBy: [{ year: "desc" }, { month: "desc" }] });
}

export function hasOpeningBalance() {
  return prisma.journalEntry.findFirst({ where: { source: "OPENING" }, select: { id: true, date: true } });
}
