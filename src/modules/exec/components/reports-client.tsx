"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";

export type DailyRow = {
  date: string; // yyyy-MM-dd
  bills: number;
  total: number;
  profit: number;
};

export type TopProductRow = {
  name: string;
  qtyBase: number;
  revenue: number;
  profit: number;
};

export type StaffRow = {
  name: string;
  bills: number;
  total: number;
  profit: number;
};

export type CustomerRow = {
  name: string;
  bills: number;
  total: number;
  profit: number;
  lastDate: string; // yyyy-MM-dd — ຊື້ຄັ້ງລ່າສຸດ
};

type SheetDef = { name: string; header: string[]; rows: (string | number)[][] };

/** สร้างไฟล์ .xlsx หลายชีทแล้วดาวน์โหลด (โหลด lib ตอนกดเท่านั้น) */
async function downloadExcel(filename: string, sheets: SheetDef[]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.header, ...s.rows]);
    // ความกว้างคอลัมน์ตามเนื้อหา
    ws["!cols"] = s.header.map((h, i) => ({
      wch: Math.max(
        h.length + 2,
        ...s.rows.map((r) => String(r[i] ?? "").length + 2),
        10
      ),
    }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}

function SalesTable({ rows, showProfit }: { rows: DailyRow[]; showProfit: boolean }) {
  const t = useT();
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.date}</TableHead>
            <TableHead className="text-right">{t.dashboard.billCount}</TableHead>
            <TableHead className="text-right">{t.total}</TableHead>
            {showProfit && (
              <TableHead className="text-right">{t.report.profit}</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground">
                {t.noData}
              </TableCell>
            </TableRow>
          )}
          {rows.map((r) => (
            <TableRow key={r.date}>
              <TableCell>{r.date}</TableCell>
              <TableCell className="text-right">{r.bills}</TableCell>
              <TableCell className="text-right">{formatMoney(r.total)}</TableCell>
              {showProfit && (
                <TableCell className="text-right">{formatMoney(r.profit)}</TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function ReportsClient({
  daily,
  topProducts,
  byStaff = [],
  byCustomer = [],
  from,
  to,
  showProfit,
  totalExpense = 0,
}: {
  daily: DailyRow[];
  topProducts: TopProductRow[];
  byStaff?: StaffRow[];
  byCustomer?: CustomerRow[];
  from: string;
  to: string;
  showProfit: boolean;
  totalExpense?: number;
}) {
  const t = useT();
  const router = useRouter();

  const monthly = useMemo(() => {
    const map = new Map<string, DailyRow>();
    for (const d of daily) {
      const month = d.date.slice(0, 7);
      const m = map.get(month) ?? { date: month, bills: 0, total: 0, profit: 0 };
      m.bills += d.bills;
      m.total += d.total;
      m.profit += d.profit;
      map.set(month, m);
    }
    return [...map.values()];
  }, [daily]);

  const sum = useMemo(
    () =>
      daily.reduce(
        (acc, d) => ({
          bills: acc.bills + d.bills,
          total: acc.total + d.total,
          profit: acc.profit + d.profit,
        }),
        { bills: 0, total: 0, profit: 0 }
      ),
    [daily]
  );

  function applyRange(formData: FormData) {
    const f = formData.get("from");
    const to_ = formData.get("to");
    router.push(`/exec/reports?from=${f}&to=${to_}`);
  }

  return (
    <div className="space-y-4">
      {/* ຊ່ວງວັນທີ */}
      <form action={applyRange} className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5">
          <Label>{t.report.from}</Label>
          <Input type="date" name="from" defaultValue={from} className="w-40" />
        </div>
        <div className="space-y-1.5">
          <Label>{t.report.to}</Label>
          <Input type="date" name="to" defaultValue={to} className="w-40" />
        </div>
        <Button type="submit" variant="secondary">
          {t.search}
        </Button>
      </form>

      {/* ສະຫຼຸບ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">{t.dashboard.billCount}</div>
            <div className="text-2xl font-bold">{sum.bills}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">{t.total}</div>
            <div className="text-2xl font-bold">{formatMoney(sum.total)} ₭</div>
          </CardContent>
        </Card>
        {showProfit && (
          <>
            <Card>
              <CardContent className="p-4">
                <div className="text-sm text-muted-foreground">{t.report.profit}</div>
                <div className="text-2xl font-bold">{formatMoney(sum.profit)} ₭</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-sm text-muted-foreground">
                  {t.expense.totalExpense}
                </div>
                <div className="text-2xl font-bold text-destructive">
                  −{formatMoney(totalExpense)} ₭
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-sm text-muted-foreground">{t.expense.netProfit}</div>
                <div className="text-2xl font-bold">
                  {formatMoney(sum.profit - totalExpense)} ₭
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Tabs defaultValue="daily">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList className="max-w-full justify-start overflow-x-auto">
            <TabsTrigger value="daily">{t.report.salesDaily}</TabsTrigger>
            <TabsTrigger value="monthly">{t.report.salesMonthly}</TabsTrigger>
            <TabsTrigger value="top">{t.report.topProducts}</TabsTrigger>
            <TabsTrigger value="customer">{t.report.salesByCustomer}</TabsTrigger>
            <TabsTrigger value="staff">{t.report.salesByStaff}</TabsTrigger>
          </TabsList>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const salesHeader: string[] = [t.date, t.dashboard.billCount, t.total];
              if (showProfit) salesHeader.push(t.report.profit);
              const salesRow = (d: DailyRow): (string | number)[] =>
                showProfit
                  ? [d.date, d.bills, d.total, d.profit]
                  : [d.date, d.bills, d.total];

              const sheets: SheetDef[] = [
                {
                  name: t.report.summary,
                  header: ["", `${from} — ${to}`],
                  rows: [
                    [t.dashboard.billCount, sum.bills],
                    [t.total, sum.total],
                    ...(showProfit
                      ? ([
                          [t.report.profit, sum.profit],
                          [t.expense.totalExpense, totalExpense],
                          [t.expense.netProfit, sum.profit - totalExpense],
                        ] as (string | number)[][])
                      : []),
                  ],
                },
                {
                  name: t.report.salesDaily,
                  header: salesHeader,
                  rows: daily.map(salesRow),
                },
                {
                  name: t.report.salesMonthly,
                  header: salesHeader,
                  rows: monthly.map(salesRow),
                },
                {
                  name: t.report.topProducts,
                  header: showProfit
                    ? [t.product.name, t.sale.qty, t.total, t.report.profit]
                    : [t.product.name, t.sale.qty, t.total],
                  rows: topProducts.map((p) =>
                    showProfit
                      ? [p.name, p.qtyBase, p.revenue, p.profit]
                      : [p.name, p.qtyBase, p.revenue]
                  ),
                },
                {
                  name: t.report.salesByStaff,
                  header: showProfit
                    ? [t.sale.seller, t.dashboard.billCount, t.total, t.report.profit]
                    : [t.sale.seller, t.dashboard.billCount, t.total],
                  rows: byStaff.map((s) =>
                    showProfit
                      ? [s.name, s.bills, s.total, s.profit]
                      : [s.name, s.bills, s.total]
                  ),
                },
                {
                  name: t.report.salesByCustomer,
                  header: showProfit
                    ? [
                        t.sale.customer,
                        t.dashboard.billCount,
                        t.total,
                        t.report.avgPerBill,
                        t.report.lastPurchase,
                        t.report.profit,
                      ]
                    : [
                        t.sale.customer,
                        t.dashboard.billCount,
                        t.total,
                        t.report.avgPerBill,
                        t.report.lastPurchase,
                      ],
                  rows: byCustomer.map((c) => {
                    const avg = c.bills > 0 ? c.total / c.bills : 0;
                    return showProfit
                      ? [c.name, c.bills, c.total, avg, c.lastDate, c.profit]
                      : [c.name, c.bills, c.total, avg, c.lastDate];
                  }),
                },
              ];
              downloadExcel(`report-${from}-${to}.xlsx`, sheets);
            }}
          >
            <Download className="size-4" />
            {t.report.exportExcel}
          </Button>
        </div>

        <TabsContent value="daily">
          <SalesTable rows={daily} showProfit={showProfit} />
        </TabsContent>
        <TabsContent value="monthly">
          <SalesTable rows={monthly} showProfit={showProfit} />
        </TabsContent>
        <TabsContent value="staff">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.sale.seller}</TableHead>
                  <TableHead className="text-right">{t.dashboard.billCount}</TableHead>
                  <TableHead className="text-right">{t.total}</TableHead>
                  <TableHead className="text-right">{t.report.avgPerBill}</TableHead>
                  {showProfit && (
                    <TableHead className="text-right">{t.report.profit}</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {byStaff.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t.noData}
                    </TableCell>
                  </TableRow>
                )}
                {byStaff.map((s) => (
                  <TableRow key={s.name}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-right">{s.bills}</TableCell>
                    <TableCell className="text-right">{formatMoney(s.total)}</TableCell>
                    <TableCell className="text-right">
                      {formatMoney(s.bills > 0 ? s.total / s.bills : 0)}
                    </TableCell>
                    {showProfit && (
                      <TableCell className="text-right">{formatMoney(s.profit)}</TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="customer">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.sale.customer}</TableHead>
                  <TableHead className="text-right">{t.dashboard.billCount}</TableHead>
                  <TableHead className="text-right">{t.total}</TableHead>
                  <TableHead className="text-right">{t.report.avgPerBill}</TableHead>
                  <TableHead className="text-right">{t.report.lastPurchase}</TableHead>
                  {showProfit && (
                    <TableHead className="text-right">{t.report.profit}</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {byCustomer.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      {t.noData}
                    </TableCell>
                  </TableRow>
                )}
                {byCustomer.map((c, i) => (
                  <TableRow key={`${c.name}-${i}`}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-right">{c.bills}</TableCell>
                    <TableCell className="text-right">{formatMoney(c.total)}</TableCell>
                    <TableCell className="text-right">
                      {formatMoney(c.bills > 0 ? c.total / c.bills : 0)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {c.lastDate}
                    </TableCell>
                    {showProfit && (
                      <TableCell className="text-right">{formatMoney(c.profit)}</TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="top">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.product.name}</TableHead>
                  <TableHead className="text-right">{t.sale.qty}</TableHead>
                  <TableHead className="text-right">{t.total}</TableHead>
                  {showProfit && (
                    <TableHead className="text-right">{t.report.profit}</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {topProducts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      {t.noData}
                    </TableCell>
                  </TableRow>
                )}
                {topProducts.map((p) => (
                  <TableRow key={p.name}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell className="text-right">{formatQty(p.qtyBase)}</TableCell>
                    <TableCell className="text-right">{formatMoney(p.revenue)}</TableCell>
                    {showProfit && (
                      <TableCell className="text-right">{formatMoney(p.profit)}</TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
