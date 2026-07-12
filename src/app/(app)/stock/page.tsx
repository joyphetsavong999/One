import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { t } from "@/lib/i18n/lo";
import { StockClient } from "./stock-client";

export const metadata = { title: `${t.menu.stock} — ${t.appName}` };

export default async function StockPage() {
  const session = await auth();
  const canManage =
    session?.user.role === "OWNER" || session?.user.role === "ADMIN";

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
