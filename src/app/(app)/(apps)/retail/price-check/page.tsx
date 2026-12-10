import { getT } from "@/core/i18n/server";
import { listPriceCheckCategories } from "@/modules/retail/queries";
import { PriceCheckClient } from "@/modules/retail/components/price-check-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.pcheck.title} — ${t.appName}` };
}

// ສິດ: proxy ກວດຈາກເມນູ (canPriceCheck), api ກວດຊ້ຳທຸກ request
export default async function PriceCheckPage() {
  const [t, categories] = await Promise.all([getT(), listPriceCheckCategories()]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-bold">{t.pcheck.title}</h1>
      <PriceCheckClient categories={categories} />
    </div>
  );
}
