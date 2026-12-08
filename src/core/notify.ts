import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import type { AppKey } from "@/core/apps";
import { canApp, mergeAccess, type AccessLevel } from "@/core/access/permissions";

type Db = Prisma.TransactionClient | typeof prisma;

/** ຜູ້ໃຊ້ທີ່ໃຊ້ງານໄດ້ ແລະມີສິດໃນແອັບ ຢ່າງໜ້ອຍ level (ລວມ OWNER) */
export async function usersWithApp(db: Db, app: AppKey, level: AccessLevel = "VIEW"): Promise<string[]> {
  const users = await db.user.findMany({
    where: { isActive: true, NOT: { employee: { status: "RESIGNED" } } },
    select: {
      id: true,
      role: true,
      accessRoles: { select: { role: { select: { apps: { select: { app: true, level: true } } } } } },
      appAccess: { select: { app: true, level: true } },
    },
  });
  return users
    .filter((u) =>
      canApp(
        mergeAccess({
          owner: u.role === "OWNER",
          roleApps: u.accessRoles.flatMap((r) => r.role.apps),
          rolePerms: [],
          userApps: u.appAccess,
          userPerms: [],
        }),
        app,
        level
      )
    )
    .map((u) => u.id);
}

/**
 * ສົ່ງແຈ້ງເຕືອນໃຫ້ທຸກຄົນທີ່ມີສິດໃນແອັບນັ້ນ. ເອີ້ນໃນ transaction ດຽວກັນກັບເຫດການ.
 * ຂໍ້ຄວາມແປຕາມ type ຕອນສະແດງ (t.notify[type]) — `subject` ແມ່ນຊື່ສິ່ງທີ່ກ່ຽວຂ້ອງ ເຊັ່ນ ຊື່ສິນຄ້າ.
 * ບໍ່ສົ່ງຊ້ຳ ຖ້າຜູ້ໃຊ້ຍັງມີແຈ້ງເຕືອນເລື່ອງດຽວກັນທີ່ບໍ່ໄດ້ອ່ານ.
 */
export async function notify(
  db: Db,
  n: { app: AppKey; type: NotifyType; subject: string; link?: string; level?: AccessLevel }
): Promise<number> {
  const recipients = await usersWithApp(db, n.app, n.level ?? "VIEW");
  if (recipients.length === 0) return 0;
  const already = await db.notification.findMany({
    where: { userId: { in: recipients }, app: n.app, type: n.type, title: n.subject, readAt: null },
    select: { userId: true },
  });
  const skip = new Set(already.map((a) => a.userId));
  const data = recipients
    .filter((id) => !skip.has(id))
    .map((userId) => ({ userId, app: n.app, type: n.type, title: n.subject, link: n.link ?? null }));
  if (data.length > 0) await db.notification.createMany({ data });
  return data.length;
}

/** ຊະນິດແຈ້ງເຕືອນ — ແຕ່ລະຊະນິດມີຂໍ້ຄວາມໃນ t.notify */
export type NotifyType =
  | "stock.low"
  | "login.failed"
  | "shift.diff"
  | "po.pending"
  | "po.toReceive"
  | "pr.new"
  | "trip.assigned"
  | "trip.done"
  | "stop.failed"
  | "leave.request"
  | "leave.decided";

/** ແຈ້ງເຕືອນຫາຄົນດຽວ (ເຊັ່ນ ຄົນຂັບທີ່ຖືກມອບຖ້ຽວ, ຜູ້ຂໍລາພັກ) */
export async function notifyUser(db: Db, n: { userId: string; app: AppKey; type: NotifyType; subject: string; link?: string }) {
  await db.notification.create({ data: { userId: n.userId, app: n.app, type: n.type, title: n.subject, link: n.link ?? null } });
}
