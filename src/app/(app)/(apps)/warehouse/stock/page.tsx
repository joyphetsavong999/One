import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { getStockPageData } from "@/modules/warehouse/queries";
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

  const { products, movements } = await getStockPageData();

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
