import { format } from "date-fns";
import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { prisma } from "@/core/db/prisma";
import { getT } from "@/core/i18n/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { attendanceMonth, myAttendanceToday } from "@/modules/hr/queries";
import { CheckInCard } from "@/modules/hr/components/attendance-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.attendance} — ${t.appName}` };
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const t = await getT();
  const session = await auth();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : format(new Date(), "yyyy-MM");
  const canManage = canApp(session!.user.access, "hr", "MANAGE");
  const me = await prisma.user.findUnique({ where: { id: session!.user.id }, select: { employeeId: true } });
  const [today, data] = await Promise.all([
    myAttendanceToday(me?.employeeId ?? null),
    attendanceMonth(Number(month.slice(0, 4)), Number(month.slice(5, 7)), canManage ? undefined : (me?.employeeId ?? "-")),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.attendance}</h1>
      <CheckInCard today={today} />
      <form method="get" className="flex items-end gap-2">
        <Input type="month" name="month" defaultValue={month} className="w-44" aria-label={t.hr.month} />
        <Button type="submit" variant="outline">
          {t.acc.show}
        </Button>
      </form>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-2">{t.hr.name}</th>
              <th className="p-2 text-right">{t.hr.days}</th>
              <th className="p-2 text-right">{t.hr.hours}</th>
            </tr>
          </thead>
          <tbody>
            {data.summary.map((s) => (
              <tr key={s.code} className="border-t">
                <td className="p-2">
                  <span className="font-mono text-xs text-muted-foreground">{s.code}</span> {s.name}
                </td>
                <td className="p-2 text-right tabular-nums">{s.days}</td>
                <td className="p-2 text-right tabular-nums">{s.hours}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="divide-y rounded-xl border bg-card text-sm">
        {data.rows.map((r) => (
          <div key={r.id} className="flex gap-3 px-3 py-1.5">
            <span className="w-24 text-muted-foreground">{r.date}</span>
            <span className="flex-1">
              {r.code} · {r.name}
            </span>
            <span className="tabular-nums">
              {format(new Date(r.checkIn), "HH:mm")} – {r.checkOut ? format(new Date(r.checkOut), "HH:mm") : "…"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
