import type { Db } from "../db";
import { mergeAccess, type Access } from "./permissions";

export type AppRole = "OWNER" | "ADMIN" | "STAFF";

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  role: AppRole;
  employeeCode: string | null;
  employeeId: string | null;
  tokenVersion: number;
  /** ບັນຊີໃຊ້ໄດ້ (ເປີດໃຊ້ + ພະນັກງານຍັງບໍ່ລາອອກ) */
  canLogin: boolean;
  access: Access;
};

/** ອ່ານຜູ້ໃຊ້ + ສິດຈິງ (ລວມທຸກກຸ່ມ + ລາຍຄົນ) ຈາກ DB */
export async function loadAuthUser(db: Db, where: { id: string } | { username: string }): Promise<
  (AuthUser & { passwordHash: string }) | null
> {
  const u = await db.user.findUnique({
    where,
    include: {
      employee: { select: { code: true, status: true } },
      accessRoles: { include: { role: { include: { apps: true, permissions: true } } } },
      appAccess: true,
      permissions: true,
    },
  });
  if (!u) return null;
  const access = mergeAccess({
    owner: u.role === "OWNER",
    roleApps: u.accessRoles.flatMap((r) => r.role.apps.map((a) => ({ app: a.app, level: a.level }))),
    rolePerms: u.accessRoles.flatMap((r) => r.role.permissions.map((p) => p.permission)),
    userApps: u.appAccess.map((a) => ({ app: a.app, level: a.level })),
    userPerms: u.permissions.map((p) => ({ permission: p.permission, allow: p.allow })),
  });
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    employeeCode: u.employee?.code ?? null,
    employeeId: u.employeeId,
    tokenVersion: u.tokenVersion,
    canLogin: u.isActive && u.employee?.status !== "RESIGNED",
    access,
    passwordHash: u.passwordHash,
  };
}

/** ລະຫັດພະນັກງານ (ບໍ່ແຍກຕົວພິມໃຫຍ່-ນ້ອຍ) ຫຼື username → userId */
export async function findUserIdByLogin(db: Db, login: string): Promise<string | null> {
  const code = login.trim().toUpperCase();
  const emp = await db.employee.findUnique({
    where: { code },
    select: { user: { select: { id: true } } },
  });
  if (emp?.user) return emp.user.id;
  const user = await db.user.findUnique({ where: { username: login.trim() }, select: { id: true } });
  return user?.id ?? null;
}
