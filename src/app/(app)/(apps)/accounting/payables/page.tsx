import { format } from "date-fns";
import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { formatMoney } from "@/core/currency";
import { getT } from "@/core/i18n/server";
import { getPayables, listSupplierPayments } from "@/modules/accounting/queries";
import { PaySupplierButton } from "@/modules/accounting/components/ledger-forms";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.payables} — ${t.appName}` };
}

export default async function PayablesPage() {
  const t = await getT();
  const session = await auth();
  const canEdit = canApp(session!.user.access, "accounting", "EDIT");
  const [rows, payments] = await Promise.all([getPayables(), listSupplierPayments()]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.payables}</h1>
      <p className="text-xs text-muted-foreground">{t.acc.payablesHint}</p>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-2">{t.acc.supplier}</th>
              <th className="p-2 text-right">{t.acc.received}</th>
              <th className="p-2 text-right">{t.acc.paid}</th>
              <th className="p-2 text-right">{t.acc.owed}</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">{t.acc.noEntries}</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-2">{r.name}</td>
                <td className="p-2 text-right tabular-nums">{formatMoney(r.received)}</td>
                <td className="p-2 text-right tabular-nums">{formatMoney(r.paid)}</td>
                <td className={`p-2 text-right font-semibold tabular-nums ${r.balance > 0 ? "text-destructive" : ""}`}>{formatMoney(r.balance)}</td>
                <td className="p-2 text-right">{canEdit && r.balance > 0 && <PaySupplierButton supplierId={r.id} supplierName={r.name} owed={r.balance} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="font-semibold">{t.acc.recentPayments}</h2>
      <div className="divide-y rounded-xl border bg-card text-sm">
        {payments.length === 0 && <p className="p-4 text-center text-muted-foreground">—</p>}
        {payments.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="font-mono text-xs">{p.code}</span>
            <span className="text-muted-foreground">{format(p.paidAt, "dd/MM/yyyy HH:mm")}</span>
            <span className="min-w-0 flex-1 truncate">{p.supplier.name}</span>
            <span className="text-xs text-muted-foreground">{p.method === "CASH" ? t.sale.cash : t.sale.transfer} · {p.user.name}</span>
            <span className="font-semibold tabular-nums">{formatMoney(Number(p.amount))} ₭</span>
          </div>
        ))}
      </div>
    </div>
  );
}
