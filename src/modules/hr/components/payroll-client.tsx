"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { approvePayrollRun, createPayrollRun, deletePayrollRun, payPayrollRun, updatePayslip } from "@/modules/hr/actions/payroll";

type Slip = { id: string; code: string; name: string; base: number; unpaidDays: number; additions: number; deductions: number; net: number; note: string | null };
type Run = { id: string; code: string; year: number; month: number; status: "DRAFT" | "APPROVED" | "PAID"; method: string | null; total: number; payslips: Slip[] };

const variant = { DRAFT: "outline", APPROVED: "default", PAID: "secondary" } as const;
type Res = { ok: boolean; error?: string };

export function PayrollClient({ runs }: { runs: Run[] }) {
  const t = useT();
  const router = useRouter();
  const [month, setMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<Res>, confirmMsg?: string) =>
    startTransition(async () => {
      if (confirmMsg && !window.confirm(confirmMsg)) return;
      const res = await fn();
      if (res.ok) {
        toast.success(t.saveSuccess);
        router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        {t.hr.payrollHint} · {t.hr.workDays}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="pr-month">{t.hr.month}</Label>
          <Input id="pr-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />
        </div>
        <Button
          disabled={pending || !/^\d{4}-\d{2}$/.test(month)}
          onClick={() => run(() => createPayrollRun({ year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) }))}
        >
          {t.hr.runPayroll}
        </Button>
      </div>
      {runs.length === 0 && <p className="rounded-xl border p-8 text-center text-muted-foreground">{t.hr.noRuns}</p>}
      {runs.map((r) => (
        <div key={r.id} className="rounded-xl border bg-card p-3 text-sm">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              {String(r.month).padStart(2, "0")}/{r.year}
            </span>
            <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
            <Badge variant={variant[r.status]}>{t.hr[`p${r.status}`]}</Badge>
            <span className="ml-auto font-semibold tabular-nums">{formatMoney(r.total)} ₭</span>
            {r.status === "DRAFT" && (
              <>
                <Button size="sm" disabled={pending} onClick={() => run(() => approvePayrollRun(r.id))}>
                  {t.hr.approvePayroll}
                </Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => deletePayrollRun(r.id), `${t.hr.deletePayroll}?`)}>
                  {t.hr.deletePayroll}
                </Button>
              </>
            )}
            {r.status === "APPROVED" && (
              <>
                <Button size="sm" disabled={pending} onClick={() => run(() => payPayrollRun({ id: r.id, method: "TRANSFER" }))}>
                  {t.hr.payPayroll} · {t.sale.transfer}
                </Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => payPayrollRun({ id: r.id, method: "CASH" }))}>
                  {t.sale.cash}
                </Button>
              </>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-1">{t.hr.name}</th>
                  <th className="p-1 text-right">{t.hr.base}</th>
                  <th className="p-1 text-right">{t.hr.unpaidDays}</th>
                  <th className="p-1 text-right">{t.hr.additions}</th>
                  <th className="p-1 text-right">{t.hr.deductions}</th>
                  <th className="p-1 text-right">{t.hr.net}</th>
                </tr>
              </thead>
              <tbody>
                {r.payslips.map((s) => (
                  <SlipRow key={s.id} slip={s} editable={r.status === "DRAFT"} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

function SlipRow({ slip, editable }: { slip: Slip; editable: boolean }) {
  const t = useT();
  const router = useRouter();
  const [add, setAdd] = useState(String(slip.additions || ""));
  const [ded, setDed] = useState(String(slip.deductions || ""));
  const [pending, startTransition] = useTransition();
  const dirty = Number(add || 0) !== slip.additions || Number(ded || 0) !== slip.deductions;
  const save = () =>
    startTransition(async () => {
      const res = await updatePayslip({ id: slip.id, additions: add || 0, deductions: ded || 0 });
      if (res.ok) router.refresh();
      else toast.error(res.error);
    });
  return (
    <tr className="border-t">
      <td className="p-1">
        <span className="font-mono text-xs text-muted-foreground">{slip.code}</span> {slip.name}
      </td>
      <td className="p-1 text-right tabular-nums">{formatMoney(slip.base)}</td>
      <td className="p-1 text-right tabular-nums">{slip.unpaidDays || ""}</td>
      <td className="p-1 text-right">
        {editable ? (
          <Input aria-label={t.hr.additions} className="ml-auto h-8 w-28 text-right" inputMode="decimal" value={add} onChange={(e) => setAdd(e.target.value.replace(/[^\d.]/g, ""))} onBlur={() => dirty && save()} disabled={pending} />
        ) : (
          formatMoney(slip.additions)
        )}
      </td>
      <td className="p-1 text-right">
        {editable ? (
          <Input aria-label={t.hr.deductions} className="ml-auto h-8 w-28 text-right" inputMode="decimal" value={ded} onChange={(e) => setDed(e.target.value.replace(/[^\d.]/g, ""))} onBlur={() => dirty && save()} disabled={pending} />
        ) : (
          formatMoney(slip.deductions)
        )}
      </td>
      <td className="p-1 text-right font-semibold tabular-nums">{formatMoney(slip.net)}</td>
    </tr>
  );
}
