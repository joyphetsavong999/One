"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { requireOwner, type ActionResult } from "@/core/access/guard";
import { PERMISSIONS } from "@/core/access/permissions";
import { APP_KEYS } from "@/modules/access/lib/apps";

const schema = z.object({
  userId: z.string().min(1),
  // null = ບໍ່ມີສິດລາຍຄົນ (ໃຊ້ຕາມກຸ່ມ)
  apps: z.array(z.object({ app: z.enum(APP_KEYS), level: z.enum(["VIEW", "EDIT", "MANAGE"]).nullable() })),
  // null = ຕາມກຸ່ມ · true = ໃຫ້ · false = ຖອນ
  permissions: z.array(z.object({ permission: z.enum(PERMISSIONS), allow: z.boolean().nullable() })),
});

/** ບັນທຶກສິດລາຍຄົນ (ແທນທີ່ທັງໝົດ) */
export async function saveUserAccess(input: z.input<typeof schema>): Promise<ActionResult> {
  const session = await requireOwner();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const { userId, apps, permissions } = parsed.data;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user) return { ok: false, error: "ບໍ່ພົບຜູ້ໃຊ້" };
  if (user.role === "OWNER") return { ok: false, error: "ເຈົ້າຂອງຮ້ານມີທຸກສິດຢູ່ແລ້ວ" };

  const appGrants = apps.filter((a) => a.level !== null) as { app: (typeof APP_KEYS)[number]; level: "VIEW" | "EDIT" | "MANAGE" }[];
  const permGrants = permissions.filter((p) => p.allow !== null) as { permission: string; allow: boolean }[];

  await prisma.$transaction(async (tx) => {
    await tx.userAppAccess.deleteMany({ where: { userId } });
    await tx.userPermission.deleteMany({ where: { userId } });
    if (appGrants.length > 0) {
      await tx.userAppAccess.createMany({ data: appGrants.map((a) => ({ userId, app: a.app, level: a.level })) });
    }
    if (permGrants.length > 0) {
      await tx.userPermission.createMany({
        data: permGrants.map((p) => ({ userId, permission: p.permission, allow: p.allow })),
      });
    }
    await audit(tx, {
      userId: session.user.id,
      action: "access.userAccess.update",
      refType: "user",
      refId: userId,
      detail: {
        apps: Object.fromEntries(appGrants.map((a) => [a.app, a.level])),
        permissions: Object.fromEntries(permGrants.map((p) => [p.permission, p.allow])),
      },
    });
  });
  revalidatePath("/access", "layout");
  return { ok: true };
}
