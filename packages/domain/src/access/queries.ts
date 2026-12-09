import type { Db } from "../db";

// read model ຂອງແອັບຈັດການສິດ — api ເອີ້ນ, web ໃຊ້ type

/** ກຸ່ມສິດທັງໝົດ + ລະດັບຕໍ່ແອັບ + ຈຳນວນສະມາຊິກ */
export async function listRoles(db: Db) {
  const roles = await db.accessRole.findMany({
    include: {
      apps: { select: { app: true, level: true } },
      permissions: { select: { permission: true } },
      _count: { select: { users: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    note: r.note ?? "",
    apps: r.apps,
    permissions: r.permissions.map((p) => p.permission),
    memberCount: r._count.users,
  }));
}

/** ຜູ້ໃຊ້ທັງໝົດ + ລະຫັດພະນັກງານ + ກຸ່ມ + ເຂົ້າລະບົບລ່າສຸດ */
export async function listUsers(db: Db) {
  const users = await db.user.findMany({
    include: {
      employee: { select: { code: true, status: true } },
      accessRoles: { select: { roleId: true } },
      loginLogs: { where: { success: true }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    code: u.employee?.code ?? null,
    isOwner: u.role === "OWNER",
    isActive: u.isActive,
    resigned: u.employee?.status === "RESIGNED",
    roleIds: u.accessRoles.map((r) => r.roleId),
    lastLoginAt: u.loginLogs[0]?.createdAt ?? null,
  }));
}

/** ສິດລາຍຄົນ + ສິດຈາກກຸ່ມ ຂອງຜູ້ໃຊ້ 1 ຄົນ (ໃຊ້ໃນໜ້າ "ສິດລາຍຄົນ") */
export async function getUserAccessDetail(db: Db, userId: string) {
  const u = await db.user.findUnique({
    where: { id: userId },
    include: {
      accessRoles: { include: { role: { include: { apps: true, permissions: true } } } },
      appAccess: true,
      permissions: true,
    },
  });
  if (!u) return null;
  return {
    isOwner: u.role === "OWNER",
    groups: u.accessRoles.map((r) => ({
      name: r.role.name,
      apps: r.role.apps.map((a) => ({ app: a.app, level: a.level })),
      permissions: r.role.permissions.map((p) => p.permission),
    })),
    personalApps: u.appAccess.map((a) => ({ app: a.app, level: a.level })),
    personalPermissions: u.permissions.map((p) => ({ permission: p.permission, allow: p.allow })),
  };
}

export async function listLoginLogs(db: Db, onlyFailed: boolean) {
  return db.loginLog.findMany({
    where: onlyFailed ? { success: false } : {},
    include: { user: { select: { name: true, employee: { select: { code: true } } } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

export async function listAuditLogs(db: Db) {
  const logs = await db.auditLog.findMany({
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  // ຊື່ເປົ້າໝາຍ (ຜູ້ໃຊ້ / ກຸ່ມສິດ) ສຳລັບສະແດງ
  const userIds = logs.filter((l) => l.refType === "user" && l.refId).map((l) => l.refId!);
  const roleIds = logs.filter((l) => l.refType === "accessRole" && l.refId).map((l) => l.refId!);
  const [users, roles] = await Promise.all([
    db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }),
    db.accessRole.findMany({ where: { id: { in: roleIds } }, select: { id: true, name: true } }),
  ]);
  const names = new Map([...users, ...roles].map((x) => [x.id, x.name]));
  return logs.map((l) => ({
    id: l.id,
    createdAt: l.createdAt,
    actor: l.user?.name ?? null,
    action: l.action,
    refType: l.refType,
    target: l.refId
      ? (names.get(l.refId) ??
        (l.detail as { name?: string; code?: string } | null)?.name ??
        (l.detail as { code?: string } | null)?.code ??
        l.refId)
      : null,
    detail: l.detail,
  }));
}

export type RoleRows = Awaited<ReturnType<typeof listRoles>>;
export type UserRows = Awaited<ReturnType<typeof listUsers>>;
export type UserAccessDetail = Awaited<ReturnType<typeof getUserAccessDetail>>;
export type LoginLogRows = Awaited<ReturnType<typeof listLoginLogs>>;
export type AuditLogRows = Awaited<ReturnType<typeof listAuditLogs>>;
