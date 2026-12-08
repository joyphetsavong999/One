import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { getPosPageData } from "@/modules/retail/queries";
import { PosClient } from "@/modules/retail/components/pos-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.pos} — ${t.appName}` };
}

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ quote?: string }>;
}) {
  const { quote: quoteId } = await searchParams;
  const { products, categories, customers, rates, hotIds, initialQuote } = await getPosPageData(quoteId);

  return (
    <PosClient
      products={serialize(products)}
      categories={categories}
      customers={customers}
      rates={rates}
      hotIds={hotIds}
      initialQuote={initialQuote}
    />
  );
}
