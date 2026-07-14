import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { t } from "@/lib/i18n/lo";
import { QuotesClient } from "./quotes-client";

export const metadata = { title: `${t.menu.quotes} — ${t.appName}` };

export default async function QuotesPage() {
  const [quotes, customers, products] = await Promise.all([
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
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.quotes}</h1>
      <QuotesClient
        quotes={serialize(quotes)}
        customers={customers}
        products={serialize(products)}
      />
    </div>
  );
}
