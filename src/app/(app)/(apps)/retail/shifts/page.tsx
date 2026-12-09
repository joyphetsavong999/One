import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { getShiftsPageData } from "@/modules/retail/queries";
import { ShiftsClient } from "@/modules/retail/components/shifts-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.shift.title} — ${t.appName}` };
}

export default async function ShiftsPage() {
  const [t, session] = await Promise.all([getT(), auth()]);
  const canManage = canApp(session!.user.access, "retail", "MANAGE");
  const { open, openSummary, history, othersOpen } = await getShiftsPageData(session!.user.id, canManage);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.shift.title}</h1>
      <ShiftsClient
        open={open ? serialize({ ...open, user: { name: session!.user.name } }) : null}
        openSummary={openSummary}
        history={serialize(history)}
        othersOpen={othersOpen}
        canManage={canManage}
      />
    </div>
  );
}
