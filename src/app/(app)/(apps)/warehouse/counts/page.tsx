import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { listStockCounts } from "@/modules/warehouse/queries";
import { listCategories } from "@/modules/master/server";
import { CountsClient } from "@/modules/warehouse/components/counts-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.stockExtra.countTitle} — ${t.appName}` };
}

export default async function CountsPage() {
  const [t, session, counts, categories] = await Promise.all([getT(), auth(), listStockCounts(), listCategories()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.stockExtra.countTitle}</h1>
      <CountsClient
        counts={serialize(counts)}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        canEdit={canApp(session!.user.access, "warehouse", "EDIT")}
      />
    </div>
  );
}
