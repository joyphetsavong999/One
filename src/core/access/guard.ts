import { auth } from "@/core/auth/auth";
import type { AppKey } from "@/core/apps";
import {
  canApp,
  hasPermission,
  type AccessLevel,
  type Permission,
} from "@/core/access/permissions";

// ຊັ້ນທີ 3 ຂອງການກັນສິດ: ທຸກ server action ກວດສິດຊ້ຳ (ບໍ່ອີງ proxy).
// session.user.access ອ່ານໃໝ່ຈາກ DB ທຸກ request (ເບິ່ງ jwt callback ໃນ auth.ts)

async function requireSession() {
  const session = await auth();
  if (!session?.user) throw new Error("UNAUTHORIZED");
  return session;
}

/** ຕ້ອງ login ເທົ່ານັ້ນ (ບໍ່ກວດແອັບ) */
export async function requireLogin() {
  return requireSession();
}

/** ຕ້ອງມີສິດໃນແອັບ ຢ່າງໜ້ອຍລະດັບ level */
export async function requireApp(app: AppKey, level: AccessLevel = "VIEW") {
  const session = await requireSession();
  if (!canApp(session.user.access, app, level)) throw new Error("FORBIDDEN");
  return session;
}

/** ຕ້ອງມີສິດໃນແອັບໃດໜຶ່ງ (ເຊັ່ນ ຮັບຊຳລະໜີ້ ໄດ້ທັງຈາກຂາຍໜ້າຮ້ານ ແລະຂາຍສົ່ງ) */
export async function requireAnyApp(...grants: [AppKey, AccessLevel][]) {
  const session = await requireSession();
  if (!grants.some(([app, level]) => canApp(session.user.access, app, level))) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

export async function requirePermission(permission: Permission) {
  const session = await requireSession();
  if (!hasPermission(session.user.access, permission)) throw new Error("FORBIDDEN");
  return session;
}

/** ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ (ເຊັ່ນ ແກ້ສິດ, ຈັດການຜູ້ໃຊ້) */
export async function requireOwner() {
  const session = await requireSession();
  if (!session.user.access.owner) throw new Error("FORBIDDEN");
  return session;
}

export type ActionResult = { ok: true } | { ok: false; error: string };
