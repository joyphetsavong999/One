import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getExchangeRates } from "@/core/settings";
import { getT } from "@/core/i18n/server";
import { PosClient } from "@/modules/retail/components/pos-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.pos} — ${t.appName}` };
}

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ quote?: string }>;
}) {
  const { quote: quoteId } = await searchParams;
  const now = new Date();
  const thirtyDaysAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 30
  );
  const [products, categories, customers, rates, hotItems] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      include: {
        baseUnit: { select: { name: true } },
        units: { include: { unit: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.category.findMany({ orderBy: { name: "asc" } }),
    prisma.customer.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        phone: true,
        address: true,
        priceTier: true,
      },
      orderBy: { name: "asc" },
    }),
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

  return (
    <PosClient
      products={serialize(products)}
      categories={categories}
      customers={customers}
      rates={rates}
      hotIds={hotIds}
      initialQuote={initialQuote}
    />
  );
}
