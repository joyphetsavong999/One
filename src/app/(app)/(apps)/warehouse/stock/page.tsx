import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { StockClient } from "@/modules/warehouse/components/stock-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.stock} — ${t.appName}` };
}

export default async function StockPage() {
  const t = await getT();
  const session = await auth();
  const canManage =
    canApp(session!.user.access, "warehouse", "MANAGE");

  const [products, movements] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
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

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.stock.title}</h1>
      <StockClient
        products={serialize(products)}
        movements={serialize(movements)}
        canManage={canManage}
      />
    </div>
  );
}
