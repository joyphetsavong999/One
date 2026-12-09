import "server-only";
import { prisma } from "@/core/db/prisma";
import { listCategories } from "@/modules/master/server";

export function listCustomers() {
  return prisma.customer.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
}

export async function getProductsPageData() {
  const [products, categories, units] = await Promise.all([
    prisma.product.findMany({
      include: {
        category: { select: { name: true } },
        baseUnit: { select: { name: true } },
        units: { include: { unit: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    listCategories(),
    prisma.unit.findMany({ orderBy: { name: "asc" } }),
  ]);
  return { products, categories, units };
}
