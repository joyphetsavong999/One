import "server-only";
import { prisma } from "@/core/db/prisma";
import { listActiveProductsWithUnits } from "@/modules/master/server";

export function listSuppliers() {
  return prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
}

export async function getPurchasesPageData() {
  const [purchases, suppliers, products] = await Promise.all([
    prisma.purchase.findMany({
      include: {
        supplier: { select: { name: true } },
        user: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
        // ไม่ดึง data (ตัวไฟล์) มาด้วย — โหลดผ่าน /api/attachments/[id] ตอนแสดง
        attachments: {
          select: { id: true, filename: true, mimeType: true, size: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    listSuppliers(),
    listActiveProductsWithUnits(),
  ]);
  return { purchases, suppliers, products };
}
