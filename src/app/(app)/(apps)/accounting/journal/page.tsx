import { format } from "date-fns";
import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { formatMoney } from "@/core/currency";
import { getT } from "@/core/i18n/server";
import { Badge } from "@/components/ui/badge";
import { hasOpeningBalance, listAccounts, listJournal } from "@/modules/accounting/queries";
import { ManualEntryForm, OpeningBalanceForm } from "@/modules/accounting/components/ledger-forms";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.journal} — ${t.appName}` };
}

export default async function JournalPage() {
  const t = await getT();
  const session = await auth();
  const canManage = canApp(session!.user.access, "accounting", "MANAGE");
  const [entries, accounts, opening] = await Promise.all([listJournal(), listAccounts(), hasOpeningBalance()]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{t.menu.journal}</h1>
        {canManage && <ManualEntryForm accounts={accounts.map((a) => ({ ...a, type: a.type as string }))} />}
      </div>
      {canManage && !opening && <OpeningBalanceForm />}
      {opening && (
        <p className="text-xs text-muted-foreground">{t.acc.openingDone.replace("{date}", format(opening.date, "dd/MM/yyyy"))}</p>
      )}
      {entries.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">{t.acc.noEntries}</p>
      ) : (
        <div className="space-y-3">
          {entries.map((e) => (
            <div key={e.id} className="rounded-xl border bg-card p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-mono font-semibold">{e.code}</span>
                <span className="text-muted-foreground">{format(e.date, "dd/MM/yyyy")}</span>
                <Badge variant={e.source === "AUTO" ? "secondary" : "default"}>{t.acc[e.source]}</Badge>
                {e.reversalOfId && <Badge variant="outline">↺</Badge>}
                {e.reversedBy && (
                  <Badge variant="outline">
                    {t.acc.reversed} {e.reversedBy.code}
                  </Badge>
                )}
                <span className="min-w-0 flex-1 truncate">{e.memo}</span>
                <span className="text-xs text-muted-foreground">{e.user.name}</span>
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {e.lines.map((l) => (
                    <tr key={l.id} className="border-t">
                      <td className={Number(l.credit) > 0 ? "py-1 pl-8" : "py-1"}>
                        <span className="font-mono text-xs text-muted-foreground">{l.account.code}</span> {l.account.name}
                      </td>
                      <td className="w-32 py-1 text-right tabular-nums">{Number(l.debit) > 0 ? formatMoney(Number(l.debit)) : ""}</td>
                      <td className="w-32 py-1 text-right tabular-nums">{Number(l.credit) > 0 ? formatMoney(Number(l.credit)) : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
