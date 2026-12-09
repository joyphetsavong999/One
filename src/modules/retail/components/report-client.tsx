"use client";

import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PrintButton } from "@/components/shared/print-button";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import type { Serialized } from "@/core/db/serialize";
import type { DailyReport, MoneyBucket } from "@one/domain/retail/report";

const ALL = "__all";

function Stat({ label, value, tone }: { label: string; value: string; tone?: "muted" | "warn" | "good" }) {
  const color = tone === "warn" ? "text-amber-600" : tone === "good" ? "text-emerald-600" : "";
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}

/** ລາຍງານປະຈຳວັນ: ເລືອກວັນທີ (+ ພະນັກງານ ສຳລັບຜູ້ຈັດການ) → ໂຫຼດໃໝ່ຜ່ານ URL */
export function ReportClient({
  report,
  date,
  today,
  canManage,
}: {
  report: Serialized<DailyReport>;
  date: string;
  today: string;
  canManage: boolean;
}) {
  const t = useT();
  const r = t.dayReport;
  const router = useRouter();
  const { totals, money, withProfit } = report;

  const go = (next: { date?: string; userId?: string | null }) => {
    const q = new URLSearchParams();
    q.set("date", next.date ?? date);
    const uid = next.userId === undefined ? report.userId : next.userId;
    if (canManage && uid) q.set("userId", uid);
    router.push(`/retail/report?${q.toString()}`);
  };

  const moneyRows: [string, MoneyBucket][] = [
    [r.fromSales, money.sale],
    [r.debtCollected, money.debt],
    [r.refunds, money.refund],
  ];
  const currencies = (["LAK", "THB", "USD"] as const).filter((c) => money.net.cashByCurrency[c] !== 0);

  return (
    <div className="space-y-4">
      {/* ຕົວກັ່ນຕອງ */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="space-y-1">
          <Label htmlFor="report-date">{t.date}</Label>
          <Input
            id="report-date"
            type="date"
            className="w-44"
            value={date}
            max={today}
            onChange={(e) => e.target.value && go({ date: e.target.value })}
          />
        </div>
        {canManage ? (
          <div className="space-y-1">
            <Label>{r.staff}</Label>
            <Select value={report.userId ?? ALL} onValueChange={(v) => go({ userId: v === ALL ? null : v })}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{r.allStaff}</SelectItem>
                {/* ພະນັກງານທີ່ເລືອກໄວ້ອາດບໍ່ມີບິນໃນມື້ໃໝ່ — ໃຫ້ຢູ່ໃນລາຍການສະເໝີ */}
                {report.userId && !report.staffOptions.some((s) => s.id === report.userId) && (
                  <SelectItem value={report.userId}>{report.userId}</SelectItem>
                )}
                {report.staffOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{r.ownOnly}</p>
        )}
        <div className="ml-auto flex gap-2">
          {date !== today && (
            <Button variant="outline" size="sm" onClick={() => go({ date: today })}>
              {r.today}
            </Button>
          )}
          <PrintButton label={t.print} />
        </div>
      </div>

      {/* ຫົວເອກະສານຕອນພິມ */}
      <p className="hidden text-sm print:block">
        {t.date}: {format(new Date(`${date}T00:00:00`), "dd/MM/yyyy")}
      </p>

      {/* ສະຫຼຸບ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={r.bills} value={String(totals.bills)} />
        <Stat label={r.net} value={formatMoney(totals.total)} />
        <Stat label={r.subtotal} value={formatMoney(totals.subtotal)} />
        <Stat label={r.discount} value={formatMoney(totals.discount)} />
        <Stat label={r.avgPerBill} value={formatMoney(totals.avgPerBill)} />
        <Stat label={r.credit} value={formatMoney(totals.credit)} tone={totals.credit > 0 ? "warn" : undefined} />
        <Stat
          label={r.cancelled}
          value={`${totals.cancelledBills} · ${formatMoney(totals.cancelledTotal)}`}
          tone={totals.cancelledBills > 0 ? "warn" : undefined}
        />
        {withProfit && totals.profit !== undefined && (
          <Stat label={r.profit} value={formatMoney(totals.profit)} tone="good" />
        )}
      </div>

      {/* ຮັບຄືນຂອງມື້ (ໃບ RT-) */}
      {report.returns.count > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={r.returnCount} value={String(report.returns.count)} tone="warn" />
          <Stat label={r.returnAmount} value={formatMoney(report.returns.amount)} />
          <Stat label={r.refund} value={formatMoney(report.returns.refund)} />
          <Stat label={r.scrap} value={formatMoney(report.returns.scrapAmount)} tone={report.returns.scrapAmount > 0 ? "warn" : undefined} />
        </div>
      )}

      {/* ເງິນທີ່ຮັບ */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{r.money}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead />
                <TableHead className="text-right">{r.cash}</TableHead>
                <TableHead className="text-right">{r.transfer}</TableHead>
                <TableHead className="text-right">{t.total}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {moneyRows.map(([label, b]) => (
                <TableRow key={label}>
                  <TableCell>{label}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(b.cashLak)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(b.transferLak)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(b.totalLak)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="font-semibold">
                <TableCell>{r.netReceived}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(money.net.cashLak)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(money.net.transferLak)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(money.net.totalLak)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          {currencies.length > 0 && (
            <p className="border-t px-4 py-2 text-sm text-muted-foreground">
              {r.cashByCurrency}:{" "}
              {currencies.map((c) => `${formatMoney(money.net.cashByCurrency[c])} ${c}`).join(" · ")}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* ສິນຄ້າຂາຍດີ */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{r.topProducts}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{r.product}</TableHead>
                  <TableHead className="text-right">{r.qty}</TableHead>
                  <TableHead className="text-right">{r.revenue}</TableHead>
                  {withProfit && <TableHead className="text-right">{r.profit}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.topProducts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={withProfit ? 4 : 3} className="text-center text-muted-foreground">
                      {r.noSales}
                    </TableCell>
                  </TableRow>
                )}
                {report.topProducts.map((p) => (
                  <TableRow key={p.productId}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      {formatQty(p.qtyBase)} {p.unitName}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(p.revenue)}</TableCell>
                    {withProfit && (
                      <TableCell className="text-right tabular-nums">{formatMoney(p.profit ?? 0)}</TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {/* ຕາມພະນັກງານ (ຜູ້ຈັດການ) */}
          {canManage && report.byStaff.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{r.byStaff}</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{r.staff}</TableHead>
                      <TableHead className="text-right">{r.bills}</TableHead>
                      <TableHead className="text-right">{r.net}</TableHead>
                      {withProfit && <TableHead className="text-right">{r.profit}</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.byStaff.map((s) => (
                      <TableRow key={s.userId}>
                        <TableCell>{s.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{s.bills}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMoney(s.total)}</TableCell>
                        {withProfit && (
                          <TableCell className="text-right tabular-nums">{formatMoney(s.profit ?? 0)}</TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* ກະຂອງມື້ */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{r.shifts}</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.shift.staff}</TableHead>
                    <TableHead>{t.status}</TableHead>
                    <TableHead className="text-right">{t.shift.expected}</TableHead>
                    <TableHead className="text-right">{t.shift.closingCash}</TableHead>
                    <TableHead className="text-right">{t.shift.difference}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.shifts.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        {r.noShifts}
                      </TableCell>
                    </TableRow>
                  )}
                  {report.shifts.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div>{s.userName}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {s.code} · {format(s.openedAt, "HH:mm")}
                          {s.closedAt ? `–${format(s.closedAt, "HH:mm")}` : ""}
                        </div>
                      </TableCell>
                      <TableCell>{s.status === "OPEN" ? t.shift.openStatus : t.shift.closedStatus}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(s.expectedCash)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {s.closingCash === null ? "—" : formatMoney(s.closingCash)}
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${
                          s.difference === null || s.difference === 0
                            ? ""
                            : s.difference < 0
                              ? "text-red-600"
                              : "text-amber-600"
                        }`}
                      >
                        {s.difference === null ? "—" : formatMoney(s.difference)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
