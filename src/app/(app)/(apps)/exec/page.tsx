import Link from "next/link";
import { format } from "date-fns";
import {
  Boxes,
  Coins,
  FileText,
  ReceiptText,
  Store,
  TrendingUp,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { auth } from "@/core/auth/auth";
import { hasPermission } from "@/core/access/permissions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney, formatQty } from "@/core/currency";
import { getT } from "@/core/i18n/server";
import { getDashboardData, getOverview } from "@/modules/exec/queries";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.dashboard} — ${t.appName}` };
}

export default async function DashboardPage() {
  const t = await getT();
  const session = await auth();
  const isOwner = hasPermission(session!.user.access, "exec.viewProfit");

  const [{ todaySales, lowStockProducts, lowStockCount, debtAgg, recentSales }, overview] = await Promise.all([
    getDashboardData(),
    getOverview(isOwner),
  ]);
  const overviewItems: { label: string; value: string; href: string; warn?: boolean }[] = [
    ...(overview.money
      ? [
          { label: t.dashboard.cashBank, value: `${formatMoney(overview.money.cash)} ₭`, href: "/accounting/cash" },
          { label: t.dashboard.monthProfit, value: `${formatMoney(overview.money.monthProfit)} ₭`, href: "/accounting/statements?tab=pl", warn: overview.money.monthProfit < 0 },
          { label: t.dashboard.payables, value: `${formatMoney(overview.money.ap)} ₭`, href: "/accounting/payables" },
          { label: t.dashboard.inventoryValue, value: `${formatMoney(overview.money.inventory)} ₭`, href: "/warehouse/stock" },
          ...(overview.money.lastPayroll !== null
            ? [{ label: t.dashboard.lastPayroll, value: `${formatMoney(overview.money.lastPayroll)} ₭`, href: "/hr/payroll" }]
            : []),
        ]
      : []),
    { label: t.dashboard.pendingPo, value: String(overview.pendingPo), href: "/purchasing/purchases", warn: overview.pendingPo > 0 },
    { label: t.dashboard.pendingDelivery, value: String(overview.pendingDelivery), href: "/delivery" },
    { label: t.dashboard.activeTrips, value: String(overview.activeTrips), href: "/delivery/trips" },
    { label: t.dashboard.onTime, value: overview.onTimePct === null ? "—" : `${overview.onTimePct}%`, href: "/delivery/trips" },
    { label: t.dashboard.pendingLeave, value: String(overview.pendingLeave), href: "/hr/leave", warn: overview.pendingLeave > 0 },
  ];

  const todayTotal = todaySales.reduce((sum, s) => sum + Number(s.total), 0);
  const todayWholesale = todaySales
    .filter((s) => s.channel === "WHOLESALE")
    .reduce((sum, s) => sum + Number(s.total), 0);
  const todayRetail = todayTotal - todayWholesale;
  const todayProfit = todaySales.reduce(
    (sum, s) =>
      sum +
      Number(s.total) -
      s.items.reduce((c, it) => c + Number(it.costBase) * Number(it.qtyBase), 0),
    0
  );
  const totalDebt =
    Number(debtAgg._sum.total ?? 0) - Number(debtAgg._sum.paidAmount ?? 0);

  const stats = [
    {
      label: t.dashboard.todaySales,
      value: `${formatMoney(todayTotal)} ₭`,
      Icon: Coins,
      iconBg: "bg-blue-500/10",
      iconColor: "text-blue-600 dark:text-blue-400",
      valueColor: "",
    },
    ...(isOwner
      ? [
          {
            label: t.dashboard.todayProfit,
            value: `${formatMoney(todayProfit)} ₭`,
            Icon: TrendingUp,
            iconBg: "bg-green-500/10",
            iconColor: "text-green-600 dark:text-green-400",
            valueColor: "",
          },
        ]
      : []),
    {
      label: t.dashboard.byChannel,
      value: `${formatMoney(todayRetail)} / ${formatMoney(todayWholesale)} ₭`,
      Icon: Store,
      iconBg: "bg-sky-500/10",
      iconColor: "text-sky-600 dark:text-sky-400",
      valueColor: "",
    },
    {
      label: t.dashboard.billCount,
      value: String(todaySales.length),
      Icon: ReceiptText,
      iconBg: "bg-slate-500/10",
      iconColor: "text-slate-600 dark:text-slate-400",
      valueColor: "",
    },
    {
      label: t.dashboard.lowStockCount,
      value: String(lowStockCount),
      Icon: Boxes,
      iconBg: "bg-amber-500/10",
      iconColor: "text-amber-600 dark:text-amber-500",
      valueColor: lowStockCount > 0 ? "text-amber-600 dark:text-amber-500" : "",
    },
    {
      label: t.dashboard.totalDebt,
      value: `${formatMoney(totalDebt)} ₭`,
      Icon: Wallet,
      iconBg: "bg-red-500/10",
      iconColor: "text-red-600 dark:text-red-400",
      valueColor: totalDebt > 0 ? "text-red-600 dark:text-red-400" : "",
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.dashboard}</h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex items-center gap-3 p-4">
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-full ${s.iconBg}`}
              >
                <s.Icon className={`size-5 ${s.iconColor}`} />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs text-muted-foreground">
                  {s.label}
                </div>
                <div className={`mt-0.5 truncate text-lg font-bold ${s.valueColor}`}>
                  {s.value}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="pt-2 font-semibold">{t.dashboard.overview}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {overviewItems.map((o) => (
          <Link key={o.label} href={o.href} className="rounded-xl border bg-card p-3 transition-colors hover:border-primary">
            <div className="truncate text-xs text-muted-foreground">{o.label}</div>
            <div className={`mt-0.5 truncate text-lg font-bold tabular-nums ${o.warn ? "text-amber-600 dark:text-amber-500" : ""}`}>{o.value}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ບິນຫຼ້າສຸດ */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4" />
              {t.dashboard.recentSales}
            </CardTitle>
            <Link href="/retail/sales" className="text-sm text-muted-foreground hover:underline">
              {t.all}
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.sale.code}</TableHead>
                  <TableHead>{t.sale.customer}</TableHead>
                  <TableHead className="text-right">{t.total}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentSales.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      {t.noData}
                    </TableCell>
                  </TableRow>
                )}
                {recentSales.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="font-mono text-xs">{s.code}</div>
                      <div className="text-xs text-muted-foreground">
                        {format(s.createdAt, "dd/MM HH:mm")}
                      </div>
                    </TableCell>
                    <TableCell>
                      {s.customer?.name ?? s.customerName ?? t.customer.walkIn}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatMoney(Number(s.total))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* ສິນຄ້າໃກ້ໝົດ */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <TriangleAlert className="size-4 text-amber-500" />
              {t.stock.lowStock}
            </CardTitle>
            <Link href="/warehouse/stock" className="text-sm text-muted-foreground hover:underline">
              {t.all}
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.product.name}</TableHead>
                  <TableHead className="text-right">{t.stock.balance}</TableHead>
                  <TableHead className="text-right">{t.product.minStock}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStockProducts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      {t.noData}
                    </TableCell>
                  </TableRow>
                )}
                {lowStockProducts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant="destructive">
                        {formatQty(Number(p.stockQty))} {p.baseUnit.name}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {formatQty(Number(p.minStock))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {totalDebt > 0 && (
        <Link
          href="/wholesale/debtors"
          className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm hover:bg-destructive/10"
        >
          <Wallet className="size-4 text-destructive" />
          {t.dashboard.totalDebt}: {formatMoney(totalDebt)} ₭
        </Link>
      )}
    </div>
  );
}
