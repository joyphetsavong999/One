import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { listReturns } from "@/modules/retail/queries";
import { ReturnsClient } from "@/modules/retail/components/returns-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.ret.title} — ${t.appName}` };
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "YYYY-MM-DD" ທີ່ເປັນວັນທີມີຈິງ */
function isRealDate(v: string | undefined): v is string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? "");
  return !!m && ymd(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) === v;
}

export default async function ReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [t, session, sp] = await Promise.all([getT(), auth(), searchParams]);
  const now = new Date();
  const today = ymd(now);
  // ຄ່າເລີ່ມຕົ້ນ 7 ມື້ຫຼ້າສຸດ. ວັນທີຜິດ / ອະນາຄົດ / ກັບດ້ານ / ເກີນ 92 ມື້ → ຄ່າເລີ່ມຕົ້ນ (api ຕອບ 400)
  let to = isRealDate(sp.to) && sp.to <= today ? sp.to : today;
  let from = isRealDate(sp.from) ? sp.from : ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
  const days = (new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86_400_000;
  if (from > to || days > 91) {
    to = today;
    from = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
  }
  const rows = await listReturns(from, to);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.ret.title}</h1>
      <ReturnsClient
        rows={rows}
        from={from}
        to={to}
        today={today}
        canManage={canApp(session!.user.access, "retail", "MANAGE")}
      />
    </div>
  );
}
