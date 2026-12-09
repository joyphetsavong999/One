"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { requireOwner, type ActionResult } from "@/core/access/guard";
import { PERMISSIONS } from "@/core/access/permissions";
import { APP_KEYS } from "@/modules/access/lib/apps";

const roleSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(60),
  note: z.string().trim().max(200).optional(),
  apps: z.array(z.object({ app: z.enum(APP_KEYS), level: z.enum(["VIEW", "EDIT", "MANAGE"]) })),
  permissions: z.array(z.enum(PERMISSIONS)),
});

/** ສ້າງ / ແກ້ໄຂກຸ່ມສິດ: ລະດັບຕໍ່ແອັບ + ການກະທຳພິເສດ (ແທນທີ່ທັງໝົດທຸກຄັ້ງ) */
export async function saveRole(input: z.input<typeof roleSchema>): Promise<ActionResult> {
  const session = await requireOwner();
  const parsed = roleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { id, name, note, apps, permissions } = parsed.data;
  // ແອັບດຽວກັນຊ້ຳ → ເອົາອັນສຸດທ້າຍ
  const byApp = new Map(apps.map((a) => [a.app, a.level]));

  try {
    await prisma.$transaction(async (tx) => {
      const role = id
        ? await tx.accessRole.update({ where: { id }, data: { name, note: note || null } })
        : await tx.accessRole.create({ data: { name, note: note || null } });
      await tx.accessRoleApp.deleteMany({ where: { roleId: role.id } });
      await tx.accessRolePermission.deleteMany({ where: { roleId: role.id } });
      if (byApp.size > 0) {
        await tx.accessRoleApp.createMany({
          data: [...byApp].map(([app, level]) => ({ roleId: role.id, app, level })),
        });
      }
      if (permissions.length > 0) {
        await tx.accessRolePermission.createMany({
          data: [...new Set(permissions)].map((permission) => ({ roleId: role.id, permission })),
        });
      }
      await audit(tx, {
        userId: session.user.id,
        action: id ? "access.role.update" : "access.role.create",
        refType: "accessRole",
        refId: role.id,
        detail: { name, apps: Object.fromEntries(byApp), permissions },
      });
    });
  } catch {
    return { ok: false, error: "ຊື່ກຸ່ມສິດນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidatePath("/access", "layout");
  return { ok: true };
}

export async function deleteRole(id: string): Promise<ActionResult> {
  const session = await requireOwner();
  const role = await prisma.accessRole.findUnique({ where: { id }, select: { name: true } });
  if (!role) return { ok: false, error: "ບໍ່ພົບກຸ່ມສິດ" };
  await prisma.$transaction(async (tx) => {
    await tx.accessRole.delete({ where: { id } }); // cascade: apps, permissions, ສະມາຊິກ
    await audit(tx, {
      userId: session.user.id,
      action: "access.role.delete",
      refType: "accessRole",
      refId: id,
      detail: { name: role.name },
    });
  });
  revalidatePath("/access", "layout");
  return { ok: true };
}
