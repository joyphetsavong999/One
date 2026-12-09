import { Injectable } from "@nestjs/common";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { roleSchema, userAccessSchema } from "@one/domain/access/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ກຸ່ມສິດ ແລະສິດລາຍຄົນ (ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ) */
@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  /** ສ້າງ / ແກ້ໄຂກຸ່ມສິດ: ລະດັບຕໍ່ແອັບ + ການກະທຳພິເສດ (ແທນທີ່ທັງໝົດທຸກຄັ້ງ) */
  async save(actor: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = roleSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { id, name, note, apps, permissions } = parsed.data;
    // ແອັບດຽວກັນຊ້ຳ → ເອົາອັນສຸດທ້າຍ
    const byApp = new Map(apps.map((a) => [a.app, a.level]));
    try {
      await this.prisma.$transaction(async (tx) => {
        const role = id
          ? await tx.accessRole.update({ where: { id }, data: { name, note: note || null } })
          : await tx.accessRole.create({ data: { name, note: note || null } });
        await tx.accessRoleApp.deleteMany({ where: { roleId: role.id } });
        await tx.accessRolePermission.deleteMany({ where: { roleId: role.id } });
        if (byApp.size > 0) {
          await tx.accessRoleApp.createMany({ data: [...byApp].map(([app, level]) => ({ roleId: role.id, app, level })) });
        }
        if (permissions.length > 0) {
          await tx.accessRolePermission.createMany({ data: [...new Set(permissions)].map((permission) => ({ roleId: role.id, permission })) });
        }
        await audit(tx, {
          userId: actor.id,
          action: id ? "access.role.update" : "access.role.create",
          refType: "accessRole",
          refId: role.id,
          detail: { name, apps: Object.fromEntries(byApp), permissions },
        });
      });
    } catch {
      return { ok: false, error: "ຊື່ກຸ່ມສິດນີ້ມີຢູ່ແລ້ວ" };
    }
    return { ok: true };
  }

  async remove(actor: ApiUser, id: string): Promise<ActionResult> {
    const role = await this.prisma.accessRole.findUnique({ where: { id }, select: { name: true } });
    if (!role) return { ok: false, error: "ບໍ່ພົບກຸ່ມສິດ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.accessRole.delete({ where: { id } }); // cascade: apps, permissions, ສະມາຊິກ
      await audit(tx, { userId: actor.id, action: "access.role.delete", refType: "accessRole", refId: id, detail: { name: role.name } });
    });
    return { ok: true };
  }

  /** ບັນທຶກສິດລາຍຄົນ (ແທນທີ່ທັງໝົດ) */
  async saveUserAccess(actor: ApiUser, userId: string, input: unknown): Promise<ActionResult> {
    const parsed = userAccessSchema.safeParse(input);
    if (!parsed.success || !userId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
    const { apps, permissions } = parsed.data;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) return { ok: false, error: "ບໍ່ພົບຜູ້ໃຊ້" };
    if (user.role === "OWNER") return { ok: false, error: "ເຈົ້າຂອງຮ້ານມີທຸກສິດຢູ່ແລ້ວ" };
    const appGrants = apps.flatMap((a) => (a.level === null ? [] : [{ app: a.app, level: a.level }]));
    const permGrants = permissions.flatMap((p) => (p.allow === null ? [] : [{ permission: p.permission, allow: p.allow }]));
    await this.prisma.$transaction(async (tx) => {
      await tx.userAppAccess.deleteMany({ where: { userId } });
      await tx.userPermission.deleteMany({ where: { userId } });
      if (appGrants.length > 0) await tx.userAppAccess.createMany({ data: appGrants.map((a) => ({ userId, ...a })) });
      if (permGrants.length > 0) await tx.userPermission.createMany({ data: permGrants.map((p) => ({ userId, ...p })) });
      await audit(tx, {
        userId: actor.id,
        action: "access.userAccess.update",
        refType: "user",
        refId: userId,
        detail: {
          apps: Object.fromEntries(appGrants.map((a) => [a.app, a.level])),
          permissions: Object.fromEntries(permGrants.map((p) => [p.permission, p.allow])),
        },
      });
    });
    return { ok: true };
  }
}
