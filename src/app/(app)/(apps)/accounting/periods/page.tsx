import { getT } from "@/core/i18n/server";
import { listPeriods } from "@/modules/accounting/queries";
import { PeriodButton } from "@/modules/accounting/components/ledger-forms";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.periods} — ${t.appName}` };
}

/** ສະແດງ 12 ເດືອນລ່າສຸດ + ງວດທີ່ເຄີຍປິດ */
export default async function PeriodsPage() {
  const t = await getT();
  const periods = await listPeriods();
  const closed = new Set(periods.filter((p) => p.status === "CLOSED").map((p) => `${p.year}-${p.month}`));
  const now = new Date();
  const months: { year: number; month: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  for (const p of periods) if (!months.some((m) => m.year === p.year && m.month === p.month)) months.push({ year: p.year, month: p.month });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.periods}</h1>
      <p className="text-xs text-muted-foreground">{t.acc.periodsHint}</p>
      <div className="divide-y rounded-xl border bg-card">
        {months.map((m) => (
          <div key={`${m.year}-${m.month}`} className="flex items-center justify-between px-3 py-2">
            <span className="font-mono">
              {String(m.month).padStart(2, "0")}/{m.year}
            </span>
            <PeriodButton year={m.year} month={m.month} closed={closed.has(`${m.year}-${m.month}`)} />
          </div>
        ))}
      </div>
    </div>
  );
}
