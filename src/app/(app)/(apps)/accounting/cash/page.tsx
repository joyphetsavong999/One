import { format } from "date-fns";
import { formatMoney } from "@/core/currency";
import { getT } from "@/core/i18n/server";
import { accountLedger } from "@/modules/accounting/queries";
import { dateRange } from "@/modules/accounting/lib/range";
import { DateRangeForm } from "@/modules/accounting/components/date-range-form";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.cashbank} — ${t.appName}` };
}

export default async function CashPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; acc?: string }> }) {
  const t = await getT();
  const sp = await searchParams;
  const code = sp.acc === "1102" ? "1102" : "1101";
  const r = dateRange(sp);
  const ledger = await accountLedger(code, r.from, r.toExclusive);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.cashbank}</h1>
      <div className="flex gap-2">
        {(["1101", "1102"] as const).map((c) => (
          <a
            key={c}
            href={`?acc=${c}&from=${r.fromStr}&to=${r.toStr}`}
            className={`rounded-md border px-3 py-1.5 text-sm ${c === code ? "border-primary bg-primary text-primary-foreground" : ""}`}
          >
            {c === "1101" ? t.acc.cash : t.acc.bank}
          </a>
        ))}
      </div>
      <DateRangeForm t={t} from={r.fromStr} to={r.toStr} extra={{ acc: code }} />
      {ledger && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-2">{t.date}</th>
                <th className="p-2">{t.acc.memo}</th>
                <th className="p-2 text-right">{t.acc.debit}</th>
                <th className="p-2 text-right">{t.acc.credit}</th>
                <th className="p-2 text-right">{t.acc.balance}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t font-medium">
                <td className="p-2" colSpan={4}>{t.acc.openingBalance}</td>
                <td className="p-2 text-right tabular-nums">{formatMoney(ledger.opening)}</td>
              </tr>
              {ledger.rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="p-2 whitespace-nowrap">{format(row.date, "dd/MM/yyyy")}</td>
                  <td className="p-2">
                    <span className="font-mono text-xs text-muted-foreground">{row.code}</span> {row.memo}
                  </td>
                  <td className="p-2 text-right tabular-nums">{row.debit ? formatMoney(row.debit) : ""}</td>
                  <td className="p-2 text-right tabular-nums">{row.credit ? formatMoney(row.credit) : ""}</td>
                  <td className="p-2 text-right tabular-nums">{formatMoney(row.balance)}</td>
                </tr>
              ))}
              <tr className="border-t bg-muted/30 font-semibold">
                <td className="p-2" colSpan={4}>{t.acc.closingBalance}</td>
                <td className="p-2 text-right tabular-nums">{formatMoney(ledger.closing)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
