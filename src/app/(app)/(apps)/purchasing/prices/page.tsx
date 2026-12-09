import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/core/currency";
import { getT } from "@/core/i18n/server";
import { getPriceComparison } from "@/modules/purchasing/queries";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.prices} — ${t.appName}` };
}

export default async function PricesPage() {
  const [t, rows] = await Promise.all([getT(), getPriceComparison()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.prices}</h1>
      <p className="text-xs text-muted-foreground">{t.pr.pricesHint}</p>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t.pr.noPrices}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => (
            <section key={r.productId} className="rounded-lg border p-3">
              <h2 className="mb-2 font-semibold">
                {r.name} <span className="text-xs font-normal text-muted-foreground">/ {r.unit}</span>
              </h2>
              <ul className="divide-y text-sm">
                {r.suppliers.map((s, i) => (
                  <li key={s.supplier} className="flex items-center gap-2 py-1.5">
                    <span className="flex-1">{s.supplier}</span>
                    {i === 0 && r.suppliers.length > 1 && <Badge variant="success">{t.pr.cheapest}</Badge>}
                    <span className="text-xs text-muted-foreground">
                      {format(s.at, "dd/MM/yyyy")} · {t.pr.times.replace("{n}", String(s.count))}
                    </span>
                    <span className="w-28 text-right font-medium">{formatMoney(s.unitCost)} ₭</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
