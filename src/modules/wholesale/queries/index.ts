import "server-only";
import { prisma } from "@/core/db/prisma";
import { listActiveProductsWithUnits, listCustomerOptions } from "@/modules/master/server";

/** ບິນທີ່ຍັງຄ້າງຊຳລະ (ລູກໜີ້) */
export function listDebtorSales() {
  return prisma.sale.findMany({
    where: { status: "COMPLETED", paymentStatus: { in: ["UNPAID", "PARTIAL"] } },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
      payments: { orderBy: { paidAt: "desc" } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function getQuotesPageData() {
  const [quotes, customers, products, saleTransports, quoteTransports] = await Promise.all([
    prisma.quotation.findMany({
      include: {
        customer: { select: { name: true } },
        user: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    listCustomerOptions(),
    listActiveProductsWithUnits(),
    // ລາຍຊື่ຂົນສົ່ງທີ່ເຄີຍໃຊ້ — ເປັນຕົວເລືອກໃນຟອร์ม
    prisma.sale.findMany({
      where: { transport: { not: null } },
      select: { transport: true },
      distinct: ["transport"],
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.quotation.findMany({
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
export function listSalesOrders() {
  return prisma.salesOrder.findMany({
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
