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
import { formatMoney, formatQty } from "@/lib/currency";
import { t } from "@/lib/i18n/lo";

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

function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const csv = [header, ...rows]
    .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function SalesTable({ rows, showProfit }: { rows: DailyRow[]; showProfit: boolean }) {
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
  from,
  to,
  showProfit,
  totalExpense = 0,
}: {
  daily: DailyRow[];
  topProducts: TopProductRow[];
  from: string;
  to: string;
  showProfit: boolean;
  totalExpense?: number;
}) {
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
    router.push(`/reports?from=${f}&to=${to_}`);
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
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="daily">{t.report.salesDaily}</TabsTrigger>
            <TabsTrigger value="monthly">{t.report.salesMonthly}</TabsTrigger>
            <TabsTrigger value="top">{t.report.topProducts}</TabsTrigger>
          </TabsList>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const header: string[] = [t.date, t.dashboard.billCount, t.total];
              if (showProfit) header.push(t.report.profit);
              downloadCsv(
                `sales-${from}-${to}.csv`,
                header,
                daily.map((d) =>
                  showProfit
                    ? [d.date, d.bills, d.total, d.profit]
                    : [d.date, d.bills, d.total]
                )
              );
            }}
          >
            <Download className="size-4" />
            {t.report.exportCsv}
          </Button>
        </div>

        <TabsContent value="daily">
          <SalesTable rows={daily} showProfit={showProfit} />
        </TabsContent>
        <TabsContent value="monthly">
          <SalesTable rows={monthly} showProfit={showProfit} />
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
