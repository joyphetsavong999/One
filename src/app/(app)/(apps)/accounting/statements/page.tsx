import { formatMoney } from "@/core/currency";
import { getT } from "@/core/i18n/server";
import { accountSums } from "@/modules/accounting/queries";
import { balanceSheet, profitAndLoss, trialBalance } from "@/modules/accounting/lib/statements";
import { dateRange } from "@/modules/accounting/lib/range";
import { DateRangeForm } from "@/modules/accounting/components/date-range-form";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.statements} — ${t.appName}` };
}

type Row = { id: string; code: string; name: string; amount: number };

function Section({ title, rows, total }: { title: string; rows: Row[]; total: number }) {
  return (
    <>
      <tr className="border-t bg-muted/40 font-semibold">
        <td className="p-2" colSpan={2}>{title}</td>
      </tr>
      {rows.map((r) => (
        <tr key={r.id} className="border-t">
          <td className="p-2 pl-6">
            <span className="font-mono text-xs text-muted-foreground">{r.code}</span> {r.name}
          </td>
          <td className="p-2 text-right tabular-nums">{formatMoney(r.amount)}</td>
        </tr>
      ))}
      <tr className="border-t font-medium">
        <td className="p-2 text-right" />
        <td className="p-2 text-right tabular-nums">{formatMoney(total)}</td>
      </tr>
    </>
  );
}

export default async function StatementsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; tab?: string }> }) {
  const t = await getT();
  const sp = await searchParams;
  const tab = sp.tab === "pl" || sp.tab === "bs" ? sp.tab : "tb";
  const r = dateRange(sp);
  const cumulative = await accountSums(r.toExclusive);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.statements}</h1>
      <div className="flex flex-wrap gap-2">
        {(["tb", "pl", "bs"] as const).map((k) => (
          <a
            key={k}
            href={`?tab=${k}&from=${r.fromStr}&to=${r.toStr}`}
            className={`rounded-md border px-3 py-1.5 text-sm ${k === tab ? "border-primary bg-primary text-primary-foreground" : ""}`}
          >
            {t.acc[k]}
          </a>
        ))}
      </div>
      <DateRangeForm t={t} from={r.fromStr} to={r.toStr} hideFrom={tab !== "pl"} extra={{ tab }} />

      {tab === "tb" &&
        (() => {
          const tb = trialBalance(cumulative.accounts, cumulative.sums);
          return (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-2">{t.acc.account}</th>
                    <th className="p-2 text-right">{t.acc.debit}</th>
                    <th className="p-2 text-right">{t.acc.credit}</th>
                  </tr>
                </thead>
                <tbody>
                  {tb.rows.map((row) => (
                    <tr key={row.id} className="border-t">
                      <td className="p-2">
                        <span className="font-mono text-xs text-muted-foreground">{row.code}</span> {row.name}
                      </td>
                      <td className="p-2 text-right tabular-nums">{row.debit ? formatMoney(row.debit) : ""}</td>
                      <td className="p-2 text-right tabular-nums">{row.credit ? formatMoney(row.credit) : ""}</td>
                    </tr>
                  ))}
                  <tr className="border-t bg-muted/30 font-semibold">
                    <td className="p-2">
                      {t.acc.totals} — <span className={tb.balanced ? "text-emerald-600" : "text-destructive"}>{tb.balanced ? t.acc.balanced : t.acc.notBalanced}</span>
                    </td>
                    <td className="p-2 text-right tabular-nums">{formatMoney(tb.totalDebit)}</td>
                    <td className="p-2 text-right tabular-nums">{formatMoney(tb.totalCredit)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          );
        })()}

      {tab === "pl" && <PL t={t} from={r.from} to={r.toExclusive} />}

      {tab === "bs" &&
        (() => {
          const bs = balanceSheet(cumulative.accounts, cumulative.sums);
          return (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <tbody>
                  <Section title={t.acc.ASSET} rows={bs.assets.rows} total={bs.assets.total} />
                  <Section title={t.acc.LIABILITY} rows={bs.liabilities.rows} total={bs.liabilities.total} />
                  <Section title={t.acc.EQUITY} rows={bs.equity.rows} total={bs.equity.total} />
                  <tr className="border-t">
                    <td className="p-2 pl-6">{t.acc.currentEarnings}</td>
                    <td className="p-2 text-right tabular-nums">{formatMoney(bs.earnings)}</td>
                  </tr>
                  <tr className="border-t bg-muted/30 font-semibold">
                    <td className="p-2">{t.acc.totalAssets}</td>
                    <td className="p-2 text-right tabular-nums">{formatMoney(bs.assets.total)}</td>
                  </tr>
                  <tr className="border-t bg-muted/30 font-semibold">
                    <td className="p-2">
                      {t.acc.totalLiabEquity} — <span className={bs.balanced ? "text-emerald-600" : "text-destructive"}>{bs.balanced ? t.acc.balanced : t.acc.notBalanced}</span>
                    </td>
                    <td className="p-2 text-right tabular-nums">{formatMoney(bs.totalLiabEquity)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          );
        })()}
    </div>
  );
}

async function PL({ t, from, to }: { t: Awaited<ReturnType<typeof getT>>; from: Date; to: Date }) {
  const { accounts, sums } = await accountSums(to, from);
  const pl = profitAndLoss(accounts, sums);
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <tbody>
          <Section title={t.acc.REVENUE} rows={pl.revenue.rows} total={pl.revenue.total} />
          <Section title={t.acc.EXPENSE} rows={pl.expenses.rows} total={pl.expenses.total} />
          <tr className="border-t bg-muted/30 font-semibold">
            <td className="p-2">{t.acc.netProfit}</td>
            <td className={`p-2 text-right tabular-nums ${pl.netProfit < 0 ? "text-destructive" : ""}`}>{formatMoney(pl.netProfit)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
