import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { QuotesClient } from "@/modules/wholesale/components/quotes-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.quotes} — ${t.appName}` };
}

export default async function QuotesPage() {
  const t = await getT();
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
    prisma.product.findMany({
      where: { isActive: true },
      include: {
        baseUnit: { select: { name: true } },
        units: { include: { unit: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
    }),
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

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.quotes}</h1>
      <QuotesClient
        quotes={serialize(quotes)}
        customers={customers}
        products={serialize(products)}
        transportOptions={transportOptions}
      />
    </div>
  );
}
