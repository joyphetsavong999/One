import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { listVehicles } from "@/modules/delivery/queries";
import { VehiclesClient } from "@/modules/delivery/components/vehicles-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.vehicles} — ${t.appName}` };
}

export default async function VehiclesPage() {
  const t = await getT();
  const session = await auth();
  const vehicles = await listVehicles();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.vehicles}</h1>
      <VehiclesClient
        vehicles={vehicles}
        canEdit={canApp(session!.user.access, "delivery", "EDIT")}
        canManage={canApp(session!.user.access, "delivery", "MANAGE")}
      />
    </div>
  );
}
