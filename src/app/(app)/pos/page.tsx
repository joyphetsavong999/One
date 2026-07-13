import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { getExchangeRates } from "@/lib/settings";
import { t } from "@/lib/i18n/lo";
import { PosClient } from "./pos-client";

export const metadata = { title: `${t.menu.pos} — ${t.appName}` };

export default async function PosPage() {
  const [products, categories, customers, rates] = await Promise.all([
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
      select: { id: true, name: true, phone: true, address: true },
      orderBy: { name: "asc" },
    }),
    getExchangeRates(),
  ]);

  return (
    <PosClient
      products={serialize(products)}
      categories={categories}
      customers={customers}
      rates={rates}
    />
  );
}
