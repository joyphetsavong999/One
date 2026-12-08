import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { getReorderSuggestions } from "@/modules/purchasing/queries";
import { listActiveProductsWithUnits } from "@/modules/master/server";
import { ReorderClient } from "@/modules/purchasing/components/reorder-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.reorder} — ${t.appName}` };
}

export default async function ReorderPage() {
  const [t, session, rows, products] = await Promise.all([getT(), auth(), getReorderSuggestions(), listActiveProductsWithUnits()]);
  const access = session!.user.access;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.reorder}</h1>
      <ReorderClient
        rows={rows}
        products={serialize(products)}
        canRequest={canApp(access, "purchasing", "EDIT") || canApp(access, "warehouse", "EDIT")}
      />
    </div>
  );
}
