import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { getBoard } from "@/modules/delivery/queries";
import { BoardClient } from "@/modules/delivery/components/board-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.deliveryBoard} — ${t.appName}` };
}

export default async function DeliveryBoardPage() {
  const t = await getT();
  const session = await auth();
  const data = await getBoard();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.deliveryBoard}</h1>
      <BoardClient {...data} canEdit={canApp(session!.user.access, "delivery", "EDIT")} />
    </div>
  );
}
