import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { listPurchasesToReceive } from "@/modules/purchasing/queries";
import { ReceivingClient } from "@/modules/warehouse/components/receiving-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.receiving} — ${t.appName}` };
}

export default async function ReceivingPage() {
  const [t, purchases] = await Promise.all([getT(), listPurchasesToReceive()]);
  const now = new Date();
  const rows = serialize(purchases).map((p) => {
    const due = p.expectedAt ? new Date(p.expectedAt) : null;
    due?.setHours(23, 59, 59, 999);
    return { ...p, status: p.status as "ORDERED" | "PARTIAL", overdue: !!due && due < now };
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.purchase.receiveTitle}</h1>
      <ReceivingClient purchases={rows} />
    </div>
  );
}
