import { Injectable } from "@nestjs/common";
import bcrypt from "bcryptjs";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { nextEmployeeCode } from "@one/domain/hr/employee-code";
import { passwordSchema, userSchema } from "@one/domain/access/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ຜູ້ໃຊ້, ລະຫັດຜ່ານ ແລະບັງຄັບອອກ (ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ) */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** ຕ້ອງເຫຼືອເຈົ້າຂອງຮ້ານທີ່ໃຊ້ງານໄດ້ຢ່າງໜ້ອຍ 1 ຄົນສະເໝີ (ກັນລັອກຕົນເອງອອກຈາກລະບົບ) */
  private otherActiveOwners(excludeUserId: string) {
    return this.prisma.user.count({ where: { role: "OWNER", isActive: true, id: { not: excludeUserId } } });
  }

  /**
   * ສ້າງ / ແກ້ໄຂຜູ້ໃຊ້. ຜູ້ໃຊ້ໃໝ່ໄດ້ລະຫັດພະນັກງານອັດຕະໂນມັດ (ໃຊ້ login).
   * ລະຫັດຜ່ານຂອງຜູ້ໃຊ້ທີ່ມີຢູ່ແລ້ວ ປ່ຽນໃນໜ້າ "ປ່ຽນ / ຣີເຊັດລະຫັດຜ່ານ" ເທົ່ານັ້ນ.
   */
  async save(actor: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = userSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ (ລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວ)" };
    const { id, name, password, isOwner, isActive, roleIds } = parsed.data;

    if (id) {
      const before = await this.prisma.user.findUnique({ where: { id } });
      if (!before) return { ok: false, error: "ບໍ່ພົບຜູ້ໃຊ້" };
      const losingOwner = before.role === "OWNER" && (!isOwner || !isActive);
      if (losingOwner && (await this.otherActiveOwners(id)) === 0) {
        return { ok: false, error: "ຕ້ອງມີເຈົ້າຂອງຮ້ານທີ່ໃຊ້ງານໄດ້ຢ່າງໜ້ອຍ 1 ຄົນ" };
      }
      if (id === actor.id && (!isOwner || !isActive)) {
        return { ok: false, error: "ປ່ຽນສິດ ຫຼືປິດບັນຊີຂອງຕົນເອງບໍ່ໄດ້" };
      }
      // OWNER ↔ ພະນັກງານ. role ເດີມ ADMIN/STAFF ເກັບໄວ້ຄືເກົ່າ (ສິດຈິງມາຈາກກຸ່ມ)
      const role = isOwner ? "OWNER" : before.role === "OWNER" ? "STAFF" : before.role;
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id },
          data: {
            name,
            role,
            isActive,
            // ປິດບັນຊີ → session ທີ່ເປີດຢູ່ໃຊ້ບໍ່ໄດ້ທັນທີ
            ...(before.isActive && !isActive ? { tokenVersion: { increment: 1 } } : {}),
          },
        });
        if (before.employeeId) await tx.employee.update({ where: { id: before.employeeId }, data: { name } });
        await tx.userAccessRole.deleteMany({ where: { userId: id } });
        if (!isOwner && roleIds.length > 0) {
          await tx.userAccessRole.createMany({ data: roleIds.map((roleId) => ({ userId: id, roleId })) });
        }
        await audit(tx, { userId: actor.id, action: "access.user.update", refType: "user", refId: id, detail: { name, isOwner, isActive, roleIds } });
      });
    } else {
      if (!password) return { ok: false, error: "ກະລຸນາຕັ້ງລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 6 ຕົວ)" };
      const passwordHash = await bcrypt.hash(password, 10);
      await this.prisma.$transaction(async (tx) => {
        const codes = await tx.employee.findMany({ select: { code: true } });
        const code = nextEmployeeCode(codes.map((c) => c.code));
        const employee = await tx.employee.create({ data: { code, name } });
        const user = await tx.user.create({
          data: {
            // username ເກັບໄວ້ເປັນລະຫັດພະນັກງານ (ໂຕພິມນ້ອຍ) — login ໃຊ້ລະຫັດພະນັກງານ
            username: code.toLowerCase(),
            name,
            role: isOwner ? "OWNER" : "STAFF",
            isActive,
            passwordHash,
            employeeId: employee.id,
          },
        });
        if (!isOwner && roleIds.length > 0) {
          await tx.userAccessRole.createMany({ data: roleIds.map((roleId) => ({ userId: user.id, roleId })) });
        }
        await audit(tx, { userId: actor.id, action: "access.user.create", refType: "user", refId: user.id, detail: { code, name, isOwner, isActive, roleIds } });
      });
    }
    return { ok: true };
  }

  /** ລຶບຜູ້ໃຊ້ (ຖ້າມີປະຫວັດການຂາຍ → ປິດບັນຊີແທນ) */
  async remove(actor: ApiUser, id: string): Promise<ActionResult> {
    if (actor.id === id) return { ok: false, error: "ລຶບບັນຊີຕົນເອງບໍ່ໄດ້" };
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) return { ok: false, error: "ບໍ່ພົບຜູ້ໃຊ້" };
    if (user.role === "OWNER" && (await this.otherActiveOwners(id)) === 0) {
      return { ok: false, error: "ຕ້ອງມີເຈົ້າຂອງຮ້ານທີ່ໃຊ້ງານໄດ້ຢ່າງໜ້ອຍ 1 ຄົນ" };
    }
    const deactivate = () => this.prisma.user.update({ where: { id }, data: { isActive: false, tokenVersion: { increment: 1 } } });
    let action = "access.user.deactivate";
    if ((await this.prisma.sale.count({ where: { userId: id } })) > 0) {
      await deactivate();
    } else {
      try {
        await this.prisma.user.delete({ where: { id } });
        action = "access.user.delete";
      } catch {
        await deactivate();
      }
    }
    await audit(this.prisma, { userId: actor.id, action, refType: "user", refId: id, detail: { name: user.name } });
    return { ok: true };
  }

  /** ບັງຄັບອອກຈາກລະບົບທຸກເຄື່ອງ (JWT ທີ່ອອກໄປແລ້ວໃຊ້ບໍ່ໄດ້ອີກ) */
  async forceLogout(actor: ApiUser, id: string): Promise<ActionResult> {
    if (actor.id === id) return { ok: false, error: "ໃຊ້ປຸ່ມ ອອກຈາກລະບົບ ສຳລັບບັນຊີຂອງຕົນເອງ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { tokenVersion: { increment: 1 } } });
      await audit(tx, { userId: actor.id, action: "access.user.forceLogout", refType: "user", refId: id });
    });
    return { ok: true };
  }

  /**
   * ປ່ຽນ / ຣີເຊັດລະຫັດຜ່ານ — ບ່ອນດຽວໃນລະບົບທີ່ປ່ຽນລະຫັດຜ່ານໄດ້ (ພະນັກງານປ່ຽນເອງບໍ່ໄດ້).
   * ຜູ້ໃຊ້ຄົນນັ້ນຈະຖືກອອກຈາກລະບົບທຸກເຄື່ອງ (ຍົກເວັ້ນປ່ຽນຂອງຕົນເອງ).
   */
  async resetPassword(actor: ApiUser, userId: string, input: unknown): Promise<ActionResult> {
    const parsed = passwordSchema.safeParse(input);
    if (!parsed.success || !userId) return { ok: false, error: "ລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວ" };
    const self = userId === actor.id;
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash, ...(self ? {} : { tokenVersion: { increment: 1 } }) } });
      // ບໍ່ບັນທຶກລະຫັດຜ່ານລົງ audit log
      await audit(tx, { userId: actor.id, action: "access.password.reset", refType: "user", refId: userId });
    });
    return { ok: true };
  }
}
