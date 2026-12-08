"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { requireRole, type ActionResult } from "@/core/access/guard";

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
  await requireRole("OWNER");
  const parsed = userSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ (ລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວ)" };
  const { username, name, role, password, isActive } = parsed.data;

  try {
    if (input.id) {
      await prisma.user.update({
        where: { id: input.id },
        data: {
          username,
          name,
          role,
          isActive,
          ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
        },
      });
    } else {
      if (!password)
        return { ok: false, error: "ກະລຸນາຕັ້ງລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 6 ຕົວ)" };
      await prisma.user.create({
        data: {
          username,
          name,
          role,
          isActive,
          passwordHash: await bcrypt.hash(password, 10),
        },
      });
    }
  } catch {
    return { ok: false, error: "ຊື່ຜູ້ໃຊ້ນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidatePath("/access/users");
  return { ok: true };
}

export async function deleteUser(id: string): Promise<ActionResult> {
  const session = await requireRole("OWNER");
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
