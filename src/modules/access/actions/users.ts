"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { requireOwner, type ActionResult } from "@/core/access/guard";
import { nextEmployeeCode } from "@/modules/access/lib/employee-code";

const userSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1),
  password: z.string().min(6).optional().or(z.literal("")),
  isOwner: z.boolean(),
  isActive: z.boolean(),
  roleIds: z.array(z.string()),
});

/** ຕ້ອງເຫຼືອເຈົ້າຂອງຮ້ານທີ່ໃຊ້ງານໄດ້ຢ່າງໜ້ອຍ 1 ຄົນສະເໝີ (ກັນລັອກຕົນເອງອອກຈາກລະບົບ) */
async function otherActiveOwners(excludeUserId: string) {
  return prisma.user.count({
    where: { role: "OWNER", isActive: true, id: { not: excludeUserId } },
  });
}

/**
 * ສ້າງ / ແກ້ໄຂຜູ້ໃຊ້. ຜູ້ໃຊ້ໃໝ່ໄດ້ລະຫັດພະນັກງານອັດຕະໂນມັດ (ໃຊ້ login).
 * ລະຫັດຜ່ານຂອງຜູ້ໃຊ້ທີ່ມີຢູ່ແລ້ວ ປ່ຽນໃນໜ້າ "ປ່ຽນ / ຣີເຊັດລະຫັດຜ່ານ" ເທົ່ານັ້ນ.
 */
export async function saveUser(input: z.input<typeof userSchema>): Promise<ActionResult> {
  const session = await requireOwner();
  const parsed = userSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ (ລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວ)" };
  const { id, name, password, isOwner, isActive, roleIds } = parsed.data;

  if (id) {
    const before = await prisma.user.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "ບໍ່ພົບຜູ້ໃຊ້" };
    const losingOwner = before.role === "OWNER" && (!isOwner || !isActive);
    if (losingOwner && (await otherActiveOwners(id)) === 0) {
      return { ok: false, error: "ຕ້ອງມີເຈົ້າຂອງຮ້ານທີ່ໃຊ້ງານໄດ້ຢ່າງໜ້ອຍ 1 ຄົນ" };
    }
    if (id === session.user.id && (!isOwner || !isActive)) {
      return { ok: false, error: "ປ່ຽນສິດ ຫຼືປິດບັນຊີຂອງຕົນເອງບໍ່ໄດ້" };
    }
    // OWNER ↔ ພະນັກງານ. role ເດີມ ADMIN/STAFF ເກັບໄວ້ຄືເກົ່າ (ສິດຈິງມາຈາກກຸ່ມ)
    const role = isOwner ? "OWNER" : before.role === "OWNER" ? "STAFF" : before.role;
    await prisma.$transaction(async (tx) => {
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
      if (before.employeeId) {
        await tx.employee.update({ where: { id: before.employeeId }, data: { name } });
      }
      await tx.userAccessRole.deleteMany({ where: { userId: id } });
      if (!isOwner && roleIds.length > 0) {
        await tx.userAccessRole.createMany({ data: roleIds.map((roleId) => ({ userId: id, roleId })) });
      }
      await audit(tx, {
        userId: session.user.id,
        action: "access.user.update",
        refType: "user",
        refId: id,
        detail: { name, isOwner, isActive, roleIds },
      });
    });
  } else {
    if (!password) return { ok: false, error: "ກະລຸນາຕັ້ງລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 6 ຕົວ)" };
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.$transaction(async (tx) => {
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
      await audit(tx, {
        userId: session.user.id,
        action: "access.user.create",
        refType: "user",
        refId: user.id,
        detail: { code, name, isOwner, isActive, roleIds },
      });
    });
  }
  revalidatePath("/access", "layout");
  return { ok: true };
}

/** ລຶບຜູ້ໃຊ້ (ຖ້າມີປະຫວັດການຂາຍ → ປິດບັນຊີແທນ) */
export async function deleteUser(id: string): Promise<ActionResult> {
  const session = await requireOwner();
  if (session.user.id === id) return { ok: false, error: "ລຶບບັນຊີຕົນເອງບໍ່ໄດ້" };
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return { ok: false, error: "ບໍ່ພົບຜູ້ໃຊ້" };
  if (user.role === "OWNER" && (await otherActiveOwners(id)) === 0) {
    return { ok: false, error: "ຕ້ອງມີເຈົ້າຂອງຮ້ານທີ່ໃຊ້ງານໄດ້ຢ່າງໜ້ອຍ 1 ຄົນ" };
  }
  const deactivate = () =>
    prisma.user.update({ where: { id }, data: { isActive: false, tokenVersion: { increment: 1 } } });
  let action = "access.user.deactivate";
  if ((await prisma.sale.count({ where: { userId: id } })) > 0) {
    await deactivate();
  } else {
    try {
      await prisma.user.delete({ where: { id } });
      action = "access.user.delete";
    } catch {
      await deactivate();
    }
  }
  await audit(prisma, {
    userId: session.user.id,
    action,
    refType: "user",
    refId: id,
    detail: { name: user.name },
  });
  revalidatePath("/access", "layout");
  return { ok: true };
}

/** ບັງຄັບອອກຈາກລະບົບທຸກເຄື່ອງ (JWT ທີ່ອອກໄປແລ້ວໃຊ້ບໍ່ໄດ້ອີກ) */
export async function forceLogout(id: string): Promise<ActionResult> {
  const session = await requireOwner();
  if (session.user.id === id) return { ok: false, error: "ໃຊ້ປຸ່ມ ອອກຈາກລະບົບ ສຳລັບບັນຊີຂອງຕົນເອງ" };
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { tokenVersion: { increment: 1 } } });
    await audit(tx, { userId: session.user.id, action: "access.user.forceLogout", refType: "user", refId: id });
  });
  revalidatePath("/access", "layout");
  return { ok: true };
}
