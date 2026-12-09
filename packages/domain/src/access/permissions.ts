// ເຄື່ອງຄິດສິດ (pure — ໃຊ້ໄດ້ທັງ server, client ແລະ proxy, ບໍ່ import prisma)
//
// ສິດຈິງຂອງຜູ້ໃຊ້ = ລວມສິດຈາກທຸກກຸ່ມສິດ (AccessRole) + ສິດລາຍຄົນ:
//   - ລະດັບແອັບ: ເອົາລະດັບສູງສຸດ (VIEW < EDIT < MANAGE) ຈາກທຸກແຫຼ່ງ
//   - ສິດການກະທຳ: ໄດ້ຈາກກຸ່ມ ຫຼືລາຍຄົນ (allow) — ຖອນລາຍຄົນ (allow = false) ຊະນະທຸກຢ່າງ
//   - OWNER: ເຂົ້າໄດ້ທຸກແອັບ (MANAGE) ແລະມີທຸກສິດສະເໝີ
import type { AppKey } from "../apps";

export type AccessLevel = "VIEW" | "EDIT" | "MANAGE";

const RANK: Record<AccessLevel, number> = { VIEW: 1, EDIT: 2, MANAGE: 3 };

/** ສິດການກະທຳພິເສດ (ນອກເໜືອລະດັບແອັບ). ເພີ່ມລາຍການໃໝ່ທີ່ນີ້ ແລະໃນຄຳແປ */
export const PERMISSIONS = [
  "exec.viewProfit", // ເຫັນຕົ້ນທຶນ / ກຳໄລ ໃນພາບລວມ ແລະລາຍງານ
  "retail.priceCheck", // ເປີດໜ້າກວດລາຄາສິນຄ້າ (ຜູ້ມີສິດຂາຍໜ້າຮ້ານ ເປີດໄດ້ຢູ່ແລ້ວ)
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export type Access = {
  owner: boolean;
  apps: Partial<Record<AppKey, AccessLevel>>;
  perms: string[];
};

export const NO_ACCESS: Access = { owner: false, apps: {}, perms: [] };

type Grant = { app: AppKey; level: AccessLevel };

export function mergeAccess(input: {
  owner: boolean;
  roleApps: Grant[];
  rolePerms: string[];
  userApps: Grant[];
  userPerms: { permission: string; allow: boolean }[];
}): Access {
  const apps: Partial<Record<AppKey, AccessLevel>> = {};
  for (const g of [...input.roleApps, ...input.userApps]) {
    const cur = apps[g.app];
    if (!cur || RANK[g.level] > RANK[cur]) apps[g.app] = g.level;
  }
  const denied = new Set(input.userPerms.filter((p) => !p.allow).map((p) => p.permission));
  const perms = new Set(
    [...input.rolePerms, ...input.userPerms.filter((p) => p.allow).map((p) => p.permission)].filter(
      (p) => !denied.has(p)
    )
  );
  return { owner: input.owner, apps, perms: [...perms].sort() };
}

/** ມີສິດໃນແອັບ ຢ່າງໜ້ອຍລະດັບ level ບໍ່ */
export function canApp(access: Access, app: AppKey, level: AccessLevel = "VIEW"): boolean {
  if (access.owner) return true;
  const have = access.apps[app];
  return !!have && RANK[have] >= RANK[level];
}

export function hasPermission(access: Access, permission: Permission): boolean {
  return access.owner || access.perms.includes(permission);
}

/**
 * ເປີດໜ້າກວດລາຄາໄດ້ບໍ່: ຜູ້ມີສິດຂາຍໜ້າຮ້ານ (retail EDIT ຂຶ້ນໄປ) ເຫັນລາຄາໃນ POS ຢູ່ແລ້ວ,
 * ຄົນອື່ນຕ້ອງໄດ້ຮັບສິດ retail.priceCheck. ພະນັກງານຂົນສົ່ງ / ສາງ ບໍ່ໄດ້ສິດນີ້ → ບໍ່ເຫັນລາຄາ
 */
export function canPriceCheck(access: Access): boolean {
  return canApp(access, "retail", "EDIT") || hasPermission(access, "retail.priceCheck");
}
