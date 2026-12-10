import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { getDailyReport } from "@/modules/retail/queries";
import { ReportClient } from "@/modules/retail/components/report-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.dayReport.title} — ${t.appName}` };
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "YYYY-MM-DD" ທີ່ເປັນວັນທີມີຈິງ (ເຊັ່ນ 2026-02-30 ບໍ່ຜ່ານ) */
function isRealDate(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return !!m && ymd(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) === v;
}

export default async function DailyReportPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; userId?: string }>;
}) {
  const [t, session, sp] = await Promise.all([getT(), auth(), searchParams]);
  const today = ymd(new Date()); // ເວລາ server = ຂອບເຂດມື້ດຽວກັບ api
  // ວັນທີຜິດຮູບແບບ ຫຼືອະນາຄົດ → ມື້ນີ້ (api ຕອບ 400 ຖ້າສົ່ງໄປ)
  const date = sp.date && isRealDate(sp.date) && sp.date <= today ? sp.date : today;
  const canManage = canApp(session!.user.access, "retail", "MANAGE");
  const report = await getDailyReport(date, canManage ? sp.userId : undefined);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.dayReport.title}</h1>
      <ReportClient report={report} date={date} today={today} canManage={canManage} />
    </div>
  );
}
