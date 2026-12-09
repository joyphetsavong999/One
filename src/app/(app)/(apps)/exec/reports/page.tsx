import { format } from "date-fns";
import { auth } from "@/core/auth/auth";
import { hasPermission } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { getProductNames, getReportRangeData } from "@/modules/exec/queries";
import {
  ReportsClient,
  type CustomerRow,
  type DailyRow,
  type StaffRow,
  type TopProductRow,
} from "@/modules/exec/components/reports-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.reports} — ${t.appName}` };
}

// STAFF ຖືກກັນຢູ່ proxy.ts — ຕົ້ນທຶນ/ກຳໄລສະແດງສະເພາະ OWNER
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const t = await getT();
  const session = await auth();
  const showProfit = hasPermission(session!.user.access, "exec.viewProfit");

  const params = await searchParams;
  const today = new Date();
  const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1);
  const from = params.from ? new Date(params.from) : defaultFrom;
  const to = params.to ? new Date(params.to) : today;
  const toEnd = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1);

  const { sales, expenseAgg } = await getReportRangeData(from, toEnd);
  const totalExpense = Number(expenseAgg._sum.amount ?? 0);

  // ສະຫຼຸບລາຍວັນ + ສິນຄ້າຂາຍດີ + ຕາມພະນັກງານ
  const dailyMap = new Map<string, DailyRow>();
  const topMap = new Map<string, TopProductRow & { productId: string }>();
  const staffMap = new Map<string, StaffRow>();
  const custMap = new Map<string, CustomerRow>();
  for (const sale of sales) {
    const day = format(sale.createdAt, "yyyy-MM-dd");
    const revenue = Number(sale.total);
    const cost = sale.items.reduce(
      (sum, it) => sum + Number(it.costBase) * Number(it.qtyBase),
      0
    );

    // ── ຕາມລູກຄ້າ ── (ລູກຄ້າໃນລະບົບ = customerId, ພິມເອງ = ຊື່, ບໍ່ມີ = ທົ່ວໄປ)
    const custKey =
      sale.customerId ??
      (sale.customerName ? `name:${sale.customerName}` : "__walkin__");
    const custName =
      sale.customer?.name ?? sale.customerName ?? t.customer.walkIn;
    const c = custMap.get(custKey) ?? {
      name: custName,
      bills: 0,
      total: 0,
      profit: 0,
      lastDate: day,
    };
    c.bills += 1;
    c.total += revenue;
    c.profit += revenue - cost;
    if (day > c.lastDate) c.lastDate = day; // sales ຮຽງ asc ຢູ່ແລ້ວ ແຕ່ກັນໄວ້
    custMap.set(custKey, c);
    const d = dailyMap.get(day) ?? { date: day, bills: 0, total: 0, profit: 0 };
    d.bills += 1;
    d.total += revenue;
    d.profit += revenue - cost;
    dailyMap.set(day, d);

    const s = staffMap.get(sale.userId) ?? {
      name: sale.user.name,
      bills: 0,
      total: 0,
      profit: 0,
    };
    s.bills += 1;
    s.total += revenue;
    s.profit += revenue - cost;
    staffMap.set(sale.userId, s);

    for (const it of sale.items) {
      const p = topMap.get(it.productId) ?? {
        productId: it.productId,
        name: "",
        qtyBase: 0,
        revenue: 0,
        profit: 0,
      };
      p.qtyBase += Number(it.qtyBase);
      p.revenue += Number(it.total);
      p.profit += Number(it.total) - Number(it.costBase) * Number(it.qtyBase);
      topMap.set(it.productId, p);
    }
  }

  // ເຕີມຊື່ສິນຄ້າ
  const productIds = [...topMap.keys()];
  if (productIds.length > 0) {
    const products = await getProductNames(productIds);
    for (const p of products) {
      const row = topMap.get(p.id);
      if (row) row.name = `${p.name} (${p.baseUnit.name})`;
    }
  }

  // ບໍ່ມີສິດເບິ່ງກຳໄລ → ບໍ່ສົ່ງຕົວເລກກຳໄລໄປ browser ເລີຍ (ບໍ່ແມ່ນແຕ່ເຊື່ອງໃນໜ້າຈໍ)
  const hide = <T extends { profit: number }>(rows: T[]) =>
    showProfit ? rows : rows.map((r) => ({ ...r, profit: 0 }));
  const daily = hide([...dailyMap.values()]);
  const topProducts = hide(
    [...topMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 30)
  );
  const byStaff = hide([...staffMap.values()].sort((a, b) => b.total - a.total));
  const byCustomer = hide([...custMap.values()].sort((a, b) => b.total - a.total));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.report.title}</h1>
      <ReportsClient
        daily={daily}
        topProducts={topProducts}
        byStaff={byStaff}
        byCustomer={byCustomer}
        from={format(from, "yyyy-MM-dd")}
        to={format(to, "yyyy-MM-dd")}
        showProfit={showProfit}
        totalExpense={totalExpense}
      />
    </div>
  );
}
