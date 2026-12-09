import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { getQuotesPageData } from "@/modules/wholesale/queries";
import { QuotesClient } from "@/modules/wholesale/components/quotes-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.quotes} — ${t.appName}` };
}

export default async function QuotesPage() {
  const t = await getT();
  const { quotes, customers, products, transportOptions } = await getQuotesPageData();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.quotes}</h1>
      <QuotesClient
        quotes={serialize(quotes)}
        customers={customers}
        products={serialize(products)}
        transportOptions={transportOptions}
      />
    </div>
  );
}
