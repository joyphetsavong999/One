import type { Db } from "../db";
import { listActiveProductsWithUnits, listPosCustomerOptions } from "../master/pickers";

// read model ຂອງແອັບຂາຍສົ່ງ — api ເອີ້ນ, web ໃຊ້ type

/** ບິນທີ່ຍັງຄ້າງຊຳລະ (ລູກໜີ້) */
export function listDebtorSales(db: Db) {
  return db.sale.findMany({
    where: { status: "COMPLETED", paymentStatus: { in: ["UNPAID", "PARTIAL"] } },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
      payments: { orderBy: { paidAt: "desc" } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function getQuotesPageData(db: Db) {
  const [quotes, customers, products, saleTransports, quoteTransports] = await Promise.all([
    db.quotation.findMany({
      include: {
        customer: { select: { name: true, priceTier: true } },
        user: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    listPosCustomerOptions(db), // + ວົງເງິນ / ໜີ້ຄ້າງ (ຊ່ອງຄົ້ນລູກຄ້າ)
    listActiveProductsWithUnits(db),
    // ລາຍຊື່ຂົນສົ່ງທີ່ເຄີຍໃຊ້ — ເປັນຕົວເລືອກໃນຟອມ
    db.sale.findMany({
      where: { transport: { not: null } },
      select: { transport: true },
      distinct: ["transport"],
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.quotation.findMany({
      where: { transport: { not: null } },
      select: { transport: true },
      distinct: ["transport"],
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);
  const transportOptions = Array.from(
    new Set(
      [...saleTransports, ...quoteTransports]
        .map((x) => x.transport?.trim())
        .filter((x): x is string => !!x)
    )
  );
  return { quotes, customers, products, transportOptions };
}

/** ໃບສັ່ງຂາຍ + ລາຍການ (ສັ່ງ / ອອກບິນແລ້ວ) + ບິນທີ່ອອກຈາກໃບນັ້ນ */
export function listSalesOrders(db: Db) {
  return db.salesOrder.findMany({
    include: {
      customer: { select: { name: true, creditLimit: true } },
      user: { select: { name: true } },
      quotation: { select: { code: true } },
      items: { include: { product: { select: { name: true } } } },
      sales: { select: { id: true, code: true, total: true, createdAt: true, status: true }, orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

export type DebtorRows = Awaited<ReturnType<typeof listDebtorSales>>;
export type QuotesPage = Awaited<ReturnType<typeof getQuotesPageData>>;
export type SalesOrderRows = Awaited<ReturnType<typeof listSalesOrders>>;
