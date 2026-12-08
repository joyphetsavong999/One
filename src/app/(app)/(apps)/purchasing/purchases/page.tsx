import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { PurchasesClient } from "@/modules/purchasing/components/purchases-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.purchases} — ${t.appName}` };
}

export default async function PurchasesPage() {
  const t = await getT();
  const session = await auth();
  const canManage =
    canApp(session!.user.access, "purchasing", "MANAGE");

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
    prisma.supplier.findMany({
      where: { isActive: true },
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
      <h1 className="text-xl font-bold">{t.menu.purchases}</h1>
      <PurchasesClient
        purchases={serialize(purchases)}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        products={serialize(products)}
        canManage={canManage}
      />
    </div>
  );
}
