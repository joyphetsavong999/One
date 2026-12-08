"use server";

import { prisma } from "@/core/db/prisma";
import { requireLogin } from "@/core/access/guard";
import { APPS, type AppKey } from "@/core/apps";

/** ໝາຍວ່າອ່ານແລ້ວ 1 ລາຍການ (ຂອງຕົນເອງເທົ່ານັ້ນ) */
export async function markNotificationRead(id: string): Promise<void> {
  const session = await requireLogin();
  await prisma.notification.updateMany({
    where: { id, userId: session.user.id, readAt: null },
    data: { readAt: new Date() },
  });
}

/** ໝາຍວ່າອ່ານແລ້ວທັງໝົດ ໃນແອັບນັ້ນ */
export async function markAllNotificationsRead(app: AppKey): Promise<void> {
  const session = await requireLogin();
  if (!APPS.some((a) => a.key === app)) return;
  await prisma.notification.updateMany({
    where: { userId: session.user.id, app, readAt: null },
    data: { readAt: new Date() },
  });
}
