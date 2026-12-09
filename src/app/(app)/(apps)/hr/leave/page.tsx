import { getT } from "@/core/i18n/server";
import { leavePage } from "@/modules/hr/queries";
import { LeaveList, LeaveRequestForm } from "@/modules/hr/components/leave-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.leave} — ${t.appName}` };
}

export default async function LeavePage() {
  const t = await getT();
  // all = null ຖ້າບໍ່ມີສິດ MANAGE (api ຕັດສິນ)
  const { linked, mine, all } = await leavePage();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.leave}</h1>
      <LeaveRequestForm linked={linked} />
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
