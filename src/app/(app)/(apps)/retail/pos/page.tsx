import { getT } from "@/core/i18n/server";
import { getMyOpenShift, getPosPageData } from "@/modules/retail/queries";
import { OpenShiftForm } from "@/modules/retail/components/open-shift-form";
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
  // ຕ້ອງເປີດກະກ່ອນຂາຍ
  if (!(await getMyOpenShift())) return <OpenShiftForm />;

  const { products, categories, customers, rates, hotIds, initialQuote } = await getPosPageData(quoteId);

  return (
    <PosClient
      products={products}
      categories={categories}
      customers={customers}
      rates={rates}
      hotIds={hotIds}
      initialQuote={initialQuote}
    />
  );
}
