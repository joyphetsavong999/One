import "server-only";
import { prisma } from "@/core/db/prisma";

export async function getStockPageData() {
  const [products, movements] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      omit: { costPrice: true }, // ໜ້າສະຕັອກບໍ່ສະແດງຕົ້ນທຶນ — ບໍ່ສົ່ງໄປ browser
      include: {
        category: { select: { name: true } },
        baseUnit: { select: { name: true } },
        units: { include: { unit: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.stockMovement.findMany({
      include: {
        product: { select: { name: true, baseUnit: { select: { name: true } } } },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
  ]);
  return { products, movements };
}
