import type { Db } from "./db";
import type { AppKey } from "./apps";

// ແຈ້ງເຕືອນຂອງຜູ້ໃຊ້ (ກະດິ່ງ + launcher) — ອ່ານ / ໝາຍອ່ານແລ້ວ ສະເພາະຂອງຕົນເອງ

export async function listNotifications(db: Db, userId: string, app: AppKey) {
  const where = { userId, app };
  const [unread, items] = await Promise.all([
    db.notification.count({ where: { ...where, readAt: null } }),
    db.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, type: true, title: true, link: true, readAt: true, createdAt: true },
    }),
  ]);
  return { unread, items };
}

/** ຈຳນວນທີ່ຍັງບໍ່ອ່ານ ແຍກຕາມແອັບ (launcher) */
export async function unreadByApp(db: Db, userId: string): Promise<Record<string, number>> {
  const rows = await db.notification.groupBy({ by: ["app"], where: { userId, readAt: null }, _count: true });
  return Object.fromEntries(rows.map((r) => [r.app, r._count]));
}

/** ໝາຍວ່າອ່ານແລ້ວ 1 ລາຍການ (ຂອງຕົນເອງເທົ່ານັ້ນ) */
export function markRead(db: Db, userId: string, id: string) {
  return db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
}

/** ໝາຍວ່າອ່ານແລ້ວທັງໝົດ ໃນແອັບນັ້ນ */
export function markAllRead(db: Db, userId: string, app: AppKey) {
  return db.notification.updateMany({ where: { userId, app, readAt: null }, data: { readAt: new Date() } });
}
