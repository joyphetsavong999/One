import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { prisma } from "@/core/db/prisma";
import { getT } from "@/core/i18n/server";
import { listLeave } from "@/modules/hr/queries";
import { LeaveList, LeaveRequestForm } from "@/modules/hr/components/leave-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.leave} — ${t.appName}` };
}

export default async function LeavePage() {
  const t = await getT();
  const session = await auth();
  const canManage = canApp(session!.user.access, "hr", "MANAGE");
  const me = await prisma.user.findUnique({ where: { id: session!.user.id }, select: { employeeId: true } });
  const [mine, all] = await Promise.all([
    me?.employeeId ? listLeave(me.employeeId) : Promise.resolve([]),
    canManage ? listLeave() : Promise.resolve(null),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.leave}</h1>
      <LeaveRequestForm linked={!!me?.employeeId} />
      <h2 className="font-semibold">{t.hr.myLeave}</h2>
      <LeaveList leaves={mine} canDecide={false} />
      {all && (
        <>
          <h2 className="font-semibold">{t.hr.allLeave}</h2>
          <LeaveList leaves={all} canDecide />
        </>
      )}
    </div>
  );
}
