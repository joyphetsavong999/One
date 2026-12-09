import { getT } from "@/core/i18n/server";
import { myTrips } from "@/modules/delivery/queries";
import { DriverClient } from "@/modules/delivery/components/driver-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.driverApp} — ${t.appName}` };
}

export default async function DriverPage() {
  const t = await getT();
  const { active, done } = await myTrips();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.dlv.myTrips}</h1>
      <DriverClient active={active} done={done} />
    </div>
  );
}
