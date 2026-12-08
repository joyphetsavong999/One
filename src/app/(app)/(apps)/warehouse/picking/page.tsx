import { format } from "date-fns";
import { PrintButton } from "@/components/shared/print-button";
import { formatQty } from "@/core/currency";
import { getT } from "@/core/i18n/server";
import { getPickingData } from "@/modules/warehouse/queries";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.stockExtra.pickTitle} — ${t.appName}` };
}

/** ໃບຈັດເຄື່ອງ: ສິ່ງທີ່ສາງຕ້ອງຈັດກຽມ (ໃບສັ່ງຂາຍທີ່ຍັງບໍ່ສົ່ງ + ບິນລໍຖ້າຈັດສົ່ງ) — ພິມໄດ້ */
export default async function PickingPage() {
  const [t, { orders, pendingSales }] = await Promise.all([getT(), getPickingData()]);
  const empty = orders.length === 0 && pendingSales.length === 0;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{t.stockExtra.pickTitle}</h1>
        {!empty && <PrintButton label={t.print} />}
      </div>
      {empty && <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t.stockExtra.nothingToPick}</p>}

      {orders.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{t.stockExtra.ordersToPick}</h2>
          {orders.map((o) => (
            <div key={o.id} className="break-inside-avoid rounded-lg border p-3">
              <div className="mb-2 flex flex-wrap gap-2 text-sm">
                <span className="font-mono font-semibold">{o.code}</span>
                <span>{o.customer.name}</span>
                {o.deliveryDate && <span className="text-muted-foreground">{t.sale.deliveryDate}: {format(o.deliveryDate, "dd/MM/yyyy")}</span>}
                {o.shipAddress && <span className="text-muted-foreground">· {o.shipAddress}</span>}
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="w-8 py-1 font-normal">☐</th>
                    <th className="py-1 font-normal">{t.doc.product}</th>
                    <th className="py-1 text-right font-normal">{t.stockExtra.toPick}</th>
                    <th className="py-1 text-right font-normal">{t.stock.balance}</th>
                  </tr>
                </thead>
                <tbody>
                  {o.items
                    .filter((it) => Number(it.qty) - Number(it.deliveredQty) > 1e-9)
                    .map((it) => (
                      <tr key={it.id} className="border-t">
                        <td className="py-1">☐</td>
                        <td className="py-1">{it.product.name}</td>
                        <td className="py-1 text-right font-medium whitespace-nowrap">
                          {formatQty(Number(it.qty) - Number(it.deliveredQty))} {it.unitName}
                        </td>
                        <td className="py-1 text-right text-muted-foreground">{formatQty(Number(it.product.stockQty))}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      )}

      {pendingSales.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{t.stockExtra.salesToDeliver}</h2>
          {pendingSales.map((s) => (
            <div key={s.id} className="break-inside-avoid rounded-lg border p-3">
              <div className="mb-2 flex flex-wrap gap-2 text-sm">
                <span className="font-mono font-semibold">{s.code}</span>
                <span>{s.customer?.name ?? s.customerName ?? t.customer.walkIn}</span>
                {s.deliveryDate && <span className="text-muted-foreground">{t.sale.deliveryDate}: {format(s.deliveryDate, "dd/MM/yyyy")}</span>}
                {s.shipAddress && <span className="text-muted-foreground">· {s.shipAddress}</span>}
              </div>
              <ul className="text-sm">
                {s.items.map((it) => (
                  <li key={it.id} className="flex gap-2 border-t py-1">
                    <span>☐</span>
                    <span className="flex-1">{it.product.name}</span>
                    <span className="font-medium whitespace-nowrap">
                      {formatQty(Number(it.qty) - Number(it.returnedQty))} {it.unitName}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
