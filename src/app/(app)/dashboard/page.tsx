import Link from "next/link";
import { format } from "date-fns";
import { FileText, TriangleAlert, Wallet } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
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
import { formatMoney, formatQty } from "@/lib/currency";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.dashboard} — ${t.appName}` };
}

export default async function DashboardPage() {
  const t = await getT();
  const session = await auth();
  const isOwner = session?.user.role === "OWNER";

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [todaySales, lowStockProducts, lowStockCount, debtAgg, recentSales] =
    await Promise.all([
      prisma.sale.findMany({
        where: { status: "COMPLETED", createdAt: { gte: todayStart } },
        include: { items: true },
      }),
      prisma.product.findMany({
        where: {
          isActive: true,
          stockQty: { lt: prisma.product.fields.minStock },
        },
        select: {
          id: true,
          name: true,
          stockQty: true,
          minStock: true,
          baseUnit: { select: { name: true } },
        },
        orderBy: { stockQty: "asc" },
        take: 5,
      }),
      prisma.product.count({
        where: {
          isActive: true,
          stockQty: { lt: prisma.product.fields.minStock },
        },
      }),
      prisma.sale.aggregate({
        where: {
          status: "COMPLETED",
          paymentStatus: { in: ["UNPAID", "PARTIAL"] },
        },
        _sum: { total: true, paidAmount: true },
      }),
      prisma.sale.findMany({
        where: { status: "COMPLETED" },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

  const todayTotal = todaySales.reduce((sum, s) => sum + Number(s.total), 0);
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
    { label: t.dashboard.todaySales, value: `${formatMoney(todayTotal)} ₭` },
    ...(isOwner
      ? [{ label: t.dashboard.todayProfit, value: `${formatMoney(todayProfit)} ₭` }]
      : []),
    { label: t.dashboard.billCount, value: String(todaySales.length) },
    { label: t.dashboard.lowStockCount, value: String(lowStockCount) },
    { label: t.dashboard.totalDebt, value: `${formatMoney(totalDebt)} ₭` },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.dashboard}</h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <div className="text-sm text-muted-foreground">{s.label}</div>
              <div className="mt-1 text-xl font-bold">{s.value}</div>
            </CardContent>
          </Card>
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
            <Link href="/sales" className="text-sm text-muted-foreground hover:underline">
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
            <Link href="/stock" className="text-sm text-muted-foreground hover:underline">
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
          href="/debtors"
          className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm hover:bg-destructive/10"
        >
          <Wallet className="size-4 text-destructive" />
          {t.dashboard.totalDebt}: {formatMoney(totalDebt)} ₭
        </Link>
      )}
    </div>
  );
}
