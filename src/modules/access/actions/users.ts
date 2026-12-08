"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { requireOwner, type ActionResult } from "@/core/access/guard";
import type { Prisma } from "@/generated/prisma/client";
import { LEGACY_ROLE_GROUP, nextEmployeeCode } from "@/modules/access/lib/employee-code";

/**
 * role ເດີມ (ADMIN/STAFF) → ຜູກກຸ່ມສິດທີ່ກົງກັນ ໃຫ້ສິດເທົ່າເກົ່າ.
 * ຊົ່ວຄາວ ຈົນກວ່າແອັບຈັດການສິດ (0b-5) ຈະໃຫ້ເລືອກກຸ່ມເອງ. OWNER ບໍ່ຕ້ອງມີກຸ່ມ.
 */
async function syncLegacyGroup(tx: Prisma.TransactionClient, userId: string, role: "OWNER" | "ADMIN" | "STAFF") {
  const legacy = Object.values(LEGACY_ROLE_GROUP);
  await tx.userAccessRole.deleteMany({ where: { userId, roleId: { in: legacy } } });
  if (role === "OWNER") return;
  const roleId = LEGACY_ROLE_GROUP[role];
  if (await tx.accessRole.findUnique({ where: { id: roleId } })) {
    await tx.userAccessRole.create({ data: { userId, roleId } });
  }
}

const userSchema = z.object({
  username: z.string().trim().min(3),
  name: z.string().trim().min(1),
  role: z.enum(["OWNER", "ADMIN", "STAFF"]),
  password: z.string().min(6).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

export async function saveUser(input: {
  id?: string;
  username: string;
  name: string;
  role: "OWNER" | "ADMIN" | "STAFF";
  password?: string;
  isActive?: boolean;
}): Promise<ActionResult> {
  await requireOwner();
  const parsed = userSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ (ລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວ)" };
  const { username, name, role, password, isActive } = parsed.data;

  try {
    if (input.id) {
      const passwordHash = password ? await bcrypt.hash(password, 10) : undefined;
      await prisma.$transaction(async (tx) => {
        const before = await tx.user.findUniqueOrThrow({ where: { id: input.id } });
        await tx.user.update({
          where: { id: input.id },
          data: { username, name, role, isActive, ...(passwordHash ? { passwordHash } : {}) },
        });
        if (before.role !== role) await syncLegacyGroup(tx, before.id, role);
      });
    } else {
      if (!password)
        return { ok: false, error: "ກະລຸນາຕັ້ງລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 6 ຕົວ)" };
      const passwordHash = await bcrypt.hash(password, 10);
      await prisma.$transaction(async (tx) => {
        // ພະນັກງານໃໝ່ທຸກຄົນໄດ້ລະຫັດພະນັກງານ (ໃຊ້ login) ອັດຕະໂນມັດ
        const codes = await tx.employee.findMany({ select: { code: true } });
        const employee = await tx.employee.create({
          data: { code: nextEmployeeCode(codes.map((c) => c.code)), name },
        });
        const user = await tx.user.create({
          data: { username, name, role, isActive, passwordHash, employeeId: employee.id },
        });
        await syncLegacyGroup(tx, user.id, role);
      });
    }
  } catch {
    return { ok: false, error: "ຊື່ຜູ້ໃຊ້ນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidatePath("/access/users");
  return { ok: true };
}

export async function deleteUser(id: string): Promise<ActionResult> {
  const session = await requireOwner();
  if (session.user.id === id)
    return { ok: false, error: "ລຶບບັນຊີຕົນເອງບໍ່ໄດ້" };
  const refCount = await prisma.sale.count({ where: { userId: id } });
  if (refCount > 0) {
    await prisma.user.update({ where: { id }, data: { isActive: false } });
  } else {
    try {
      await prisma.user.delete({ where: { id } });
    } catch {
      await prisma.user.update({ where: { id }, data: { isActive: false } });
    }
  }
  revalidatePath("/access/users");
  return { ok: true };
}
