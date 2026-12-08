import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { listTrips } from "@/modules/delivery/queries";
import { TripCard } from "@/modules/delivery/components/trip-card";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.trips} — ${t.appName}` };
}

export default async function TripsPage() {
  const t = await getT();
  const session = await auth();
  const canManage = canApp(session!.user.access, "delivery", "MANAGE");
  const trips = await listTrips();
  const active = trips.filter((x) => x.status === "PLANNED" || x.status === "IN_PROGRESS");
  const history = trips.filter((x) => x.status === "DONE" || x.status === "CANCELLED");
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.trips}</h1>
      <h2 className="font-semibold">{t.dlv.active}</h2>
      {active.length === 0 && <p className="text-sm text-muted-foreground">{t.dlv.noTrips}</p>}
      {active.map((trip) => (
        <TripCard key={trip.id} trip={trip} canManage={canManage} />
      ))}
      <h2 className="pt-2 font-semibold">{t.dlv.history}</h2>
      {history.length === 0 && <p className="text-sm text-muted-foreground">{t.dlv.noTrips}</p>}
      {history.map((trip) => (
        <TripCard key={trip.id} trip={trip} canManage={canManage} />
      ))}
    </div>
  );
}
