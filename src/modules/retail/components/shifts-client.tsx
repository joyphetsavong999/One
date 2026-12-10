"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { closeShift } from "@/modules/retail/actions/shifts";
import type { ShiftSummary } from "@/modules/retail/lib/shift";
import { OpenShiftForm } from "./open-shift-form";

type ShiftRow = {
  id: string;
  code: string;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  closedAt: string | null;
  openingCash: string;
  expectedCash: string | null;
  closingCash: string | null;
  note: string | null;
  userId: string;
  user: { name: string };
};

function Diff({ value }: { value: number }) {
  const t = useT();
  if (value === 0) return <Badge variant="outline">{t.shift.balanced}</Badge>;
  return (
    <Badge variant={value < 0 ? "destructive" : "warning"}>
      {value < 0 ? t.shift.short : t.shift.over} {formatMoney(Math.abs(value))}
    </Badge>
  );
}

/** heldCount = ບິນທີ່ຜູ້ປິດກະພັກໄວ້ → ເຕືອນ ແຕ່ບໍ່ຫ້າມປິດ (ຄົນອື່ນເອີ້ນຂາຍຕໍ່ໄດ້) */
function CloseForm({ shiftId, expected, heldCount = 0 }: { shiftId: string; expected: number; heldCount?: number }) {
  const t = useT();
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const diff = amount === "" ? null : Math.round((Number(amount) - expected) * 100) / 100;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await closeShift({ shiftId, closingCash: amount || 0, note });
          if (res.ok) {
            toast.success(t.shift.closedResult.replace("{diff}", formatMoney(res.difference ?? 0)));
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`closing-${shiftId}`}>{t.shift.closingCash}</Label>
        <Input
          id={`closing-${shiftId}`}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          aria-describedby={`closing-hint-${shiftId}`}
        />
        <p id={`closing-hint-${shiftId}`} className="text-xs text-muted-foreground">
          {t.shift.closingHint}
        </p>
      </div>
      {diff !== null && (
        <p className="flex items-center gap-2 text-sm">
          {t.shift.difference}: <Diff value={diff} />
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor={`note-${shiftId}`}>{t.note}</Label>
        <Input id={`note-${shiftId}`} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {heldCount > 0 && (
        <p role="status" className="rounded-md bg-amber-50 p-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {t.held.closeWarn.replace("{n}", String(heldCount))}
        </p>
      )}
      <Button type="submit" variant="destructive" className="w-full" disabled={pending || amount === ""}>
        {t.shift.close}
      </Button>
    </form>
  );
}

function SummaryList({ s, openingCash }: { s: ShiftSummary; openingCash: number }) {
  const t = useT();
  const row = (label: string, value: string, strong = false) => (
    <div className="flex justify-between gap-3 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-bold" : ""}>{value}</dd>
    </div>
  );
  return (
    <dl className="divide-y text-sm">
      {row(t.shift.openingCash, formatMoney(openingCash))}
      {row(t.shift.cashIn, formatMoney(s.cashInLak))}
      {row(t.shift.transfers, formatMoney(s.transferLak))}
      {row(
        t.shift.byCurrency,
        `₭ ${formatMoney(s.cashByCurrency.LAK)} · ฿ ${formatMoney(s.cashByCurrency.THB)} · $ ${formatMoney(s.cashByCurrency.USD)}`
      )}
      {row(t.shift.expected, `${formatMoney(s.expectedCash)} ₭`, true)}
    </dl>
  );
}

export function ShiftsClient({
  open,
  openSummary,
  history,
  othersOpen,
  canManage,
  myHeldCount = 0,
}: {
  open: ShiftRow | null;
  openSummary: ShiftSummary | null;
  history: ShiftRow[];
  othersOpen: Record<string, ShiftSummary>;
  canManage: boolean;
  /** ບິນທີ່ຂ້ອຍພັກໄວ້ (ເຕືອນຕອນປິດກະ) */
  myHeldCount?: number;
}) {
  const t = useT();
  return (
    <div className="space-y-6">
      <section className="max-w-xl rounded-xl border bg-card p-4">
        <h2 className="mb-3 font-semibold">{t.shift.current}</h2>
        {open && openSummary ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                {open.code} · {t.shift.openedAt} {format(new Date(open.openedAt), "dd/MM/yyyy HH:mm")}
              </p>
              <SummaryList s={openSummary} openingCash={Number(open.openingCash)} />
            </div>
            <CloseForm shiftId={open.id} expected={openSummary.expectedCash} heldCount={myHeldCount} />
          </div>
        ) : (
          <OpenShiftForm compact />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t.shift.history}</h2>
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.sale.code}</TableHead>
                <TableHead>{t.shift.staff}</TableHead>
                <TableHead>{t.shift.openedAt}</TableHead>
                <TableHead>{t.shift.closedAt}</TableHead>
                <TableHead className="text-right">{t.shift.expected}</TableHead>
                <TableHead className="text-right">{t.shift.closingCash}</TableHead>
                <TableHead>{t.shift.difference}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((h) => {
                const live = othersOpen[h.id];
                return (
                  <TableRow key={h.id}>
                    <TableCell className="font-mono text-xs">{h.code}</TableCell>
                    <TableCell>{h.user.name}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {format(new Date(h.openedAt), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {h.closedAt ? (
                        format(new Date(h.closedAt), "dd/MM/yyyy HH:mm")
                      ) : (
                        <Badge variant="warning">{t.shift.openStatus}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {h.expectedCash !== null
                        ? formatMoney(h.expectedCash)
                        : live
                          ? formatMoney(live.expectedCash)
                          : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {h.closingCash !== null ? formatMoney(h.closingCash) : "—"}
                    </TableCell>
                    <TableCell>
                      {h.closingCash !== null && h.expectedCash !== null ? (
                        <Diff value={Math.round((Number(h.closingCash) - Number(h.expectedCash)) * 100) / 100} />
                      ) : canManage && live ? (
                        <details>
                          <summary className="cursor-pointer text-xs text-primary">{t.shift.closeFor}</summary>
                          <div className="mt-2 w-64">
                            <CloseForm shiftId={h.id} expected={live.expectedCash} />
                          </div>
                        </details>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
              {history.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {t.noData}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
