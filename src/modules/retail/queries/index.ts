import "server-only";
import { prisma } from "@/core/db/prisma";
import { getExchangeRates } from "@/core/settings";
import { listActiveProductsWithUnits, listCategories, listCustomerOptions } from "@/modules/master/server";

export function listSalesHistory() {
  return prisma.sale.findMany({
    include: {
      customer: { select: { name: true } },
      user: { select: { name: true } },
      // ບໍ່ສົ່ງຕົ້ນທຶນ (costBase) ໄປ browser — ໜ້ານີ້ບໍ່ສະແດງ
      items: { omit: { costBase: true }, include: { product: { select: { name: true } } } },
      payments: { orderBy: { paidAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
}

/** ຂໍ້ມູນໜ້າ POS (+ ໂຫຼດໃບສະເໜີລາຄາເຂົ້າກະຕ່າ ຖ້າເປີດຈາກໃບສະເໜີ) */
export async function getPosPageData(quoteId: string | undefined) {
  const now = new Date();
  const thirtyDaysAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 30
  );
  const [products, categories, customers, rates, hotItems] = await Promise.all([
    listActiveProductsWithUnits(),
    listCategories(),
    listCustomerOptions(),
    getExchangeRates(),
    // ສິນຄ້າຂາຍດີ 30 ວັນຫຼ້າສຸດ — ສະແດງກ່ອນໃນ POS
    prisma.saleItem.groupBy({
      by: ["productId"],
      where: {
        sale: { status: "COMPLETED", createdAt: { gte: thirtyDaysAgo } },
      },
      _sum: { qtyBase: true },
      orderBy: { _sum: { qtyBase: "desc" } },
      take: 24,
    }),
  ]);
  const hotIds = hotItems.map((h) => h.productId);

  // ເປີດຈາກໃບສະເໜີລາຄາ → ໂຫຼດລາຍການເຂົ້າກະຕ່າ
  let initialQuote = null;
  if (quoteId) {
    const quote = await prisma.quotation.findFirst({
      where: { id: quoteId, status: "OPEN" },
      include: {
        items: {
          include: {
            product: {
              include: {
                baseUnit: { select: { name: true } },
                units: { include: { unit: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });
    if (quote) {
      initialQuote = {
        quoteId: quote.id,
        customerId: quote.customerId,
        customerName: quote.customerName ?? "",
        discount: Number(quote.discount) > 0 ? quote.discount.toString() : "",
        shipAddress: quote.shipAddress ?? "",
        shipPhone: quote.shipPhone ?? "",
        transport: quote.transport ?? "",
        cart: quote.items.map((it) => ({
          productId: it.productId,
          name: it.product.name,
          unitId: it.unitId,
          unitName: it.unitName,
          unitOptions: [
            {
              unitId: it.product.baseUnitId,
              name: it.product.baseUnit.name,
              sellPrice: it.product.sellPrice.toString(),
            },
            ...it.product.units.map((u) => ({
              unitId: u.unitId,
              name: u.unit.name,
              sellPrice: u.sellPrice.toString(),
            })),
          ],
          qty: it.qty.toString(),
          unitPrice: it.unitPrice.toString(),
        })),
      };
    }
  }

  return { products, categories, customers, rates, hotIds, initialQuote };
}

/** ເອກະສານທີ່ພິມ (ສຳເນົາ) — ກັ່ນຕອງຕາມບິນຂາຍ / ໃບສະເໜີລາຄາ */
export function listPrintedDocs(filter: "SALE" | "QUOTE" | null) {
  return prisma.printedDoc.findMany({
    where:
      filter === "SALE"
        ? { saleId: { not: null } }
        : filter === "QUOTE"
          ? { quoteId: { not: null } }
          : {},
    select: {
      id: true,
      docType: true,
      createdAt: true,
      sale: { select: { code: true } },
      quote: { select: { code: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
}
